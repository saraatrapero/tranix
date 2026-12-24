/**
 * Código de acceso por móvil (solo servidor) para leer y firmar presupuestos y albaranes.
 *
 * - Se genera un código de 6 cifras, se guarda solo su huella (HMAC) y caduca.
 * - El cliente lo recibe por WhatsApp y lo escribe en la página de firma.
 * - Si es correcto, el navegador recibe una cookie firmada (httpOnly) que le da acceso
 *   a ese documento durante un tiempo limitado. Sin esa cookie no se puede ver ni firmar.
 */
import { createHmac, randomInt, timingSafeEqual } from "crypto"
import { cookies } from "next/headers"
import { createAdminClient } from "@/lib/supabase/server"
import { signSession, verifySession } from "@/lib/session"
import type { DocumentoFirma } from "@/lib/firma-evidencias"

export const DOCUMENTOS_FIRMA: DocumentoFirma[] = ["albaran", "presupuesto_pedido", "presupuesto_reserva"]
export const esDocumentoFirma = (d: any): d is DocumentoFirma => DOCUMENTOS_FIRMA.includes(d)
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Validez del código enviado (el cliente puede tardar en abrir el WhatsApp). */
export const VALIDEZ_CODIGO_MS: Record<DocumentoFirma, number> = {
  albaran: 30 * 60 * 1000, // se firma en el momento de la entrega
  presupuesto_pedido: 72 * 60 * 60 * 1000,
  presupuesto_reserva: 72 * 60 * 60 * 1000,
}
/** Tiempo que dura el acceso una vez metido el código. */
const ACCESO_MS = 2 * 60 * 60 * 1000
export const MAX_INTENTOS = 5

function secreto(): string {
  const s = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (s) return s
  if (process.env.NODE_ENV === "production") throw new Error("Falta SESSION_SECRET")
  return "dev-only-insecure-secret"
}

const huella = (doc: DocumentoFirma, refId: string, codigo: string) =>
  createHmac("sha256", secreto()).update(`codigo-firma:${doc}:${refId}:${codigo}`).digest("hex")

const nombreCookie = (doc: DocumentoFirma, refId: string) => `fc_${doc}_${refId.replace(/-/g, "")}`

/** Teléfono a formato internacional sin «+» (móviles españoles de 9 cifras → 34XXXXXXXXX). */
export function normalizarTelefono(t?: string | null): string | null {
  let n = String(t || "").replace(/[^\d+]/g, "")
  if (!n) return null
  if (n.startsWith("+")) n = n.slice(1)
  else if (n.startsWith("00")) n = n.slice(2)
  if (/^[6789]\d{8}$/.test(n)) n = "34" + n
  return /^\d{9,15}$/.test(n) ? n : null
}

export const telefonoOculto = (t?: string | null) => {
  const n = String(t || "")
  return n.length > 4 ? `${"*".repeat(Math.max(0, n.length - 3))}${n.slice(-3)}` : n
}

/** Crea un código nuevo (anula los anteriores del mismo documento). Devuelve el código en claro solo aquí. */
export async function crearCodigoFirma(doc: DocumentoFirma, refId: string, telefono: string | null, creadoPor: string | null) {
  const supabase = createAdminClient()
  if (!supabase) throw new Error("Base de datos no disponible")
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0")
  const caduca = new Date(Date.now() + VALIDEZ_CODIGO_MS[doc])
  await supabase.from("firma_codigos").update({ anulado: true }).eq("documento", doc).eq("ref_id", refId).is("verificado_en", null)
  const { error } = await supabase.from("firma_codigos").insert({
    documento: doc,
    ref_id: refId,
    codigo_hash: huella(doc, refId, codigo),
    telefono,
    creado_por: creadoPor,
    caduca_en: caduca.toISOString(),
  })
  if (error) {
    const falta = error.code === "42P01" || /does not exist|schema cache|Could not find the table/i.test(error.message || "")
    throw new Error(falta ? "Falta crear la tabla de códigos: ejecuta scripts/73-codigos-firma.sql en Supabase." : "No se pudo crear el código")
  }
  return { codigo, caduca }
}

export type ResultadoCodigo = "ok" | "incorrecto" | "caducado" | "bloqueado" | "sin_codigo"

/** Comprueba el código y, si es correcto, da acceso a este navegador (cookie firmada). */
export async function comprobarCodigoFirma(doc: DocumentoFirma, refId: string, codigo: string): Promise<{ resultado: ResultadoCodigo; restantes?: number }> {
  const supabase = createAdminClient()
  if (!supabase) return { resultado: "sin_codigo" }
  const { data: c } = await supabase
    .from("firma_codigos")
    .select("id, codigo_hash, caduca_en, intentos, verificado_en, anulado")
    .eq("documento", doc)
    .eq("ref_id", refId)
    .eq("anulado", false)
    .order("creado_en", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!c) return { resultado: "sin_codigo" }
  if ((c as any).intentos >= MAX_INTENTOS) return { resultado: "bloqueado" }
  if (new Date((c as any).caduca_en).getTime() < Date.now()) return { resultado: "caducado" }

  const limpio = String(codigo || "").replace(/\D/g, "")
  const a = Buffer.from(huella(doc, refId, limpio))
  const b = Buffer.from(String((c as any).codigo_hash))
  const ok = limpio.length === 6 && a.length === b.length && timingSafeEqual(a, b)
  if (!ok) {
    const intentos = (c as any).intentos + 1
    await supabase.from("firma_codigos").update({ intentos }).eq("id", (c as any).id)
    return { resultado: intentos >= MAX_INTENTOS ? "bloqueado" : "incorrecto", restantes: Math.max(0, MAX_INTENTOS - intentos) }
  }

  if (!(c as any).verificado_en) await supabase.from("firma_codigos").update({ verificado_en: new Date().toISOString() }).eq("id", (c as any).id)
  const exp = Date.now() + ACCESO_MS
  ;(await cookies()).set(nombreCookie(doc, refId), await signSession({ doc, ref: refId, exp }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(ACCESO_MS / 1000),
  })
  return { resultado: "ok" }
}

/** ¿Este navegador ha metido el código correcto para este documento? */
export async function tieneAccesoCodigo(doc: DocumentoFirma, refId: string): Promise<boolean> {
  try {
    const v = (await cookies()).get(nombreCookie(doc, refId))?.value
    const d = await verifySession<{ doc: string; ref: string; exp: number }>(v)
    return !!d && d.doc === doc && d.ref === refId && Number(d.exp) > Date.now()
  } catch {
    return false
  }
}

/** Mensaje de WhatsApp listo para enviar con el código y el enlace. */
export function urlWhatsAppCodigo(telefono: string | null, texto: string): string {
  return `https://wa.me/${telefono || ""}?text=${encodeURIComponent(texto)}`
}

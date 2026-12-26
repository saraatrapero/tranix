/**
 * Evidencias de firma (solo servidor): cronología de eventos encadenada con SHA-256.
 * Registrar NUNCA rompe la firma: cualquier fallo se ignora.
 */
import { createHash } from "crypto"
import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/server"

export type TipoEventoFirma =
  | "enlace_emitido"
  | "enlace_abierto"
  | "consentimiento_aceptado"
  | "firma_registrada"
  | "expediente_completado"
  | "email_enviado"
  | "codigo_enviado"
  | "codigo_verificado"
  | "codigo_incorrecto"
  | "documento_visto"

/** Documento al que pertenece la cronología: albarán (por defecto) o presupuesto de pedido/reserva. */
export type DocumentoFirma = "albaran" | "presupuesto_pedido" | "presupuesto_reserva"

export interface EventoFirma {
  id?: string
  /** id del documento (albarán, pedido o reserva); la columna se llama albaran_id por compatibilidad */
  albaran_id: string
  documento?: DocumentoFirma | string
  seq: number
  creado_en: string
  tipo: TipoEventoFirma | string
  actor: string | null
  ip: string | null
  user_agent: string | null
  datos: any
  hash_prev: string | null
  hash: string
}

export const sha256 = (t: string | Buffer) => createHash("sha256").update(t).digest("hex")

/** JSON con claves ordenadas: misma entrada → misma huella. */
export function canonico(v: any): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null)
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]"
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}"
}

export function hashEvento(e: Pick<EventoFirma, "albaran_id" | "documento" | "seq" | "creado_en" | "tipo" | "actor" | "ip" | "user_agent" | "datos" | "hash_prev">): string {
  const base: any = { a: e.albaran_id, s: e.seq, t: e.creado_en, ty: e.tipo, ac: e.actor, ip: e.ip, ua: e.user_agent, d: e.datos, p: e.hash_prev }
  // Los albaranes conservan la huella de siempre; los demás documentos incluyen su tipo
  if (e.documento && e.documento !== "albaran") base.doc = e.documento
  return sha256(canonico(base))
}

/** Comprueba que cada evento encadena con el anterior y que su hash es correcto. */
export function verificarCadena(eventos: EventoFirma[]): { valida: boolean; fallaEn?: number } {
  let prev: string | null = null
  for (const e of eventos) {
    if ((e.hash_prev ?? null) !== prev) return { valida: false, fallaEn: e.seq }
    if (hashEvento({ ...e, hash_prev: e.hash_prev ?? null }) !== e.hash) return { valida: false, fallaEn: e.seq }
    prev = e.hash
  }
  return { valida: true }
}

export function dispositivoDe(ua: string | null | undefined): string {
  if (!ua) return "—"
  const os = /iPad/.test(ua) ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Desconocido"
  const ver = ua.match(/(?:Edg|Chrome|Firefox|Version)\/(\d+)/)?.[1]
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador"
  return `${os} · ${nav}${ver ? " " + ver : ""}`
}

async function red(): Promise<{ ip: string | null; ua: string | null }> {
  try {
    const h = await headers()
    return {
      ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
      ua: (h.get("user-agent") || "").slice(0, 300) || null,
    }
  } catch {
    return { ip: null, ua: null }
  }
}

/** Añade un evento a la cadena del documento (con la IP y el dispositivo observados por el servidor). */
export async function registrarEventoFirma(
  albaranId: string,
  tipo: TipoEventoFirma,
  actor: string | null,
  datos?: any,
  documento: DocumentoFirma = "albaran",
): Promise<void> {
  try {
    const supabase = createAdminClient()
    if (!supabase) return
    const { ip, ua } = await red()
    for (let intento = 0; intento < 3; intento++) {
      let q = supabase.from("firma_eventos").select("seq, hash").eq("albaran_id", albaranId)
      if (documento !== "albaran") q = q.eq("documento", documento)
      const { data: ult } = await q.order("seq", { ascending: false }).limit(1).maybeSingle()
      const seq = (ult?.seq ?? 0) + 1
      const base = {
        albaran_id: albaranId,
        ...(documento !== "albaran" ? { documento } : {}),
        seq,
        creado_en: new Date().toISOString(),
        tipo,
        actor,
        ip,
        user_agent: ua,
        datos: datos ?? null,
        hash_prev: (ult?.hash as string) ?? null,
      }
      const { error } = await supabase.from("firma_eventos").insert({ ...base, hash: hashEvento(base) })
      if (!error) return
      if ((error as any).code !== "23505") return // solo se reintenta si otro evento ocupó el mismo seq
    }
  } catch {
    /* nunca romper la firma */
  }
}

export async function leerEventosFirma(albaranId: string, documento: DocumentoFirma = "albaran"): Promise<EventoFirma[]> {
  const supabase = createAdminClient()
  if (!supabase) return []
  let q = supabase.from("firma_eventos").select("*").eq("albaran_id", albaranId)
  if (documento !== "albaran") q = q.eq("documento", documento)
  const { data } = await q.order("seq", { ascending: true })
  // Al verificar, los eventos de albarán se calculan sin tipo de documento (como siempre)
  return ((data as EventoFirma[]) || []).map((e) => (documento === "albaran" ? { ...e, documento: undefined } : e))
}

/** Huella SHA-256 del contenido del albarán (sin firma ni fotos) para detectar cambios posteriores. */
export async function huellaContenidoAlbaran(albaranId: string): Promise<string | null> {
  try {
    const supabase = createAdminClient()
    if (!supabase) return null
    const { data: a } = await supabase.from("albaranes").select("*").eq("id", albaranId).maybeSingle()
    if (!a) return null
    const { firma_cliente, foto_entrega, foto_fecha, estado, fecha_entrega, updated_at, ...resto } = a as any
    let items: any[] = []
    if (a.pedido_id) {
      const { data } = await supabase.from("items_pedido").select("articulo_codigo, articulo_nombre, cantidad").eq("pedido_id", a.pedido_id)
      items = (data as any[]) || []
    }
    return sha256(canonico({ albaran: resto, items }))
  } catch {
    return null
  }
}

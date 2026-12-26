"use server"

import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/server"
import { exigirModulo, getUsuarioActual } from "@/lib/auth-helpers"
import { estadoTokenFirma, tokenFirmaAlbaran } from "@/lib/session"
import { registrarEventoFirma, type DocumentoFirma } from "@/lib/firma-evidencias"
import {
  crearCodigoFirma,
  comprobarCodigoFirma,
  esDocumentoFirma,
  normalizarTelefono,
  telefonoOculto,
  urlWhatsAppCodigo,
  UUID,
  VALIDEZ_CODIGO_MS,
} from "@/lib/firma-codigo"

async function urlBase(): Promise<string> {
  for (const v of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
    const u = (v || "").trim().replace(/\/+$/, "")
    if (/^https?:\/\//.test(u) && !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(u)) return u
  }
  const h = await headers()
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000"
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}

const nombreUsuario = (u: any) => (u ? [u.nombre, u.apellidos].filter(Boolean).join(" ") || u.username : "aplicación")

interface DatosDocumento {
  firmado: boolean
  telefono: string | null
  numero: string
  cliente: string
}

/** Datos mínimos del documento: si está firmado, teléfono del cliente, número y nombre. */
async function datosDocumento(doc: DocumentoFirma, refId: string): Promise<DatosDocumento | null> {
  const supabase = createAdminClient()
  if (!supabase) return null
  const tel = async (clienteId?: string | null) => {
    if (!clienteId) return null
    const { data } = await supabase.from("clientes").select("telefono, nombre, apellidos, empresa").eq("id", clienteId).maybeSingle()
    return data as any
  }
  if (doc === "presupuesto_pedido" || doc === "presupuesto_reserva") {
    const tabla = doc === "presupuesto_pedido" ? "pedidos" : "reservas"
    const { data: d } = await supabase.from(tabla).select("*").eq("id", refId).maybeSingle()
    if (!d) return null
    const c = await tel((d as any).cliente_id)
    return {
      firmado: Boolean((d as any).firma_cliente || (d as any).fecha_firma),
      telefono: (d as any).cliente_telefono || c?.telefono || null,
      numero: (d as any).numero_pedido || (d as any).numero_reserva || refId.slice(0, 8),
      cliente: (d as any).cliente_nombre || [c?.nombre, c?.apellidos].filter(Boolean).join(" ") || c?.empresa || "",
    }
  }
  const { data: a } = await supabase
    .from("albaranes")
    .select("numero_albaran, firma_cliente, pedido:pedidos(cliente_id, cliente_nombre, cliente_telefono)")
    .eq("id", refId)
    .maybeSingle()
  if (!a) return null
  const p = (a as any).pedido || {}
  const c = await tel(p.cliente_id)
  return {
    firmado: Boolean((a as any).firma_cliente),
    telefono: p.cliente_telefono || c?.telefono || null,
    numero: (a as any).numero_albaran || refId.slice(0, 8),
    cliente: p.cliente_nombre || [c?.nombre, c?.apellidos].filter(Boolean).join(" ") || c?.empresa || "",
  }
}

/** ¿Puede el usuario conectado enviar el código de este documento? */
async function puedeEnviar(doc: DocumentoFirma, refId: string): Promise<{ ok: boolean; usuario?: any; error?: string }> {
  if (doc === "presupuesto_pedido") {
    const a = await exigirModulo("pedidos", "editar")
    return a.ok ? { ok: true, usuario: a.usuario } : { ok: false, error: a.error }
  }
  if (doc === "presupuesto_reserva") {
    const a = await exigirModulo("reservas", "editar")
    return a.ok ? { ok: true, usuario: a.usuario } : { ok: false, error: a.error }
  }
  // Albarán: personal de facturación o el conductor asignado
  const fact = await exigirModulo("facturacion", "ver")
  if (fact.ok) return { ok: true, usuario: fact.usuario }
  const u = await getUsuarioActual()
  if (u?.id) {
    const supabase = createAdminClient()
    const { data } = supabase ? await supabase.from("albaranes").select("responsable_entrega").eq("id", refId).maybeSingle() : { data: null }
    if (data?.responsable_entrega && String(data.responsable_entrega) === String(u.id)) return { ok: true, usuario: u }
  }
  return { ok: false, error: "No tienes permiso para enviar el código de firma" }
}

/**
 * Genera un código de firma nuevo y prepara el WhatsApp para el móvil del cliente.
 * `telefono` permite escribir otro número si el cliente no tiene o es distinto.
 */
export async function enviarCodigoFirma(
  doc: string,
  refId: string,
  telefono?: string,
): Promise<{ success: boolean; error?: string; codigo?: string; whatsappUrl?: string; telefono?: string; caduca?: string; enlace?: string }> {
  if (!esDocumentoFirma(doc) || !UUID.test(String(refId))) return { success: false, error: "Documento no válido" }
  const permiso = await puedeEnviar(doc, refId)
  if (!permiso.ok) return { success: false, error: permiso.error }
  const datos = await datosDocumento(doc, refId)
  if (!datos) return { success: false, error: "Documento no encontrado" }
  if (datos.firmado) return { success: false, error: "Este documento ya está firmado" }

  const tel = normalizarTelefono(telefono || datos.telefono)
  if (!tel) return { success: false, error: "El cliente no tiene un móvil válido. Escribe el número para enviarle el código." }

  try {
    const { codigo, caduca } = await crearCodigoFirma(doc, refId, tel, nombreUsuario(permiso.usuario))
    const base = await urlBase()
    let enlace: string
    let texto: string
    const horas = Math.round(VALIDEZ_CODIGO_MS[doc] / 3600000)
    if (doc === "albaran") {
      // Enlace con token propio: el código es lo que da acceso; el token solo prueba que el enlace es auténtico
      enlace = `${base}/facturacion/albaran/firmar/${refId}?t=${encodeURIComponent(await tokenFirmaAlbaran(refId, VALIDEZ_CODIGO_MS.albaran))}`
      texto = `Tranix: tu código para ver y firmar el albarán ${datos.numero} es ${codigo}. Ábrelo aquí: ${enlace} (válido 30 minutos). No lo compartas con nadie.`
    } else {
      const ruta = doc === "presupuesto_pedido" ? "pedidos" : "reservas"
      enlace = `${base}/${ruta}/presupuesto/firmar/${refId}`
      texto = `Tranix: tu código para ver y firmar el presupuesto ${datos.numero} es ${codigo}. Ábrelo aquí: ${enlace} (válido ${horas} horas). No lo compartas con nadie.`
    }
    await registrarEventoFirma(
      refId,
      "codigo_enviado",
      nombreUsuario(permiso.usuario),
      { canal: "whatsapp", telefono: telefonoOculto(tel), caduca: caduca.toISOString() },
      doc,
    )
    return { success: true, codigo, whatsappUrl: urlWhatsAppCodigo(tel, texto), telefono: telefonoOculto(tel), caduca: caduca.toISOString(), enlace }
  } catch (e: any) {
    return { success: false, error: e?.message || "No se pudo crear el código" }
  }
}

/** Página pública: el cliente escribe el código recibido en el móvil. */
export async function comprobarCodigoFirmaCliente(
  doc: string,
  refId: string,
  codigo: string,
  token?: string,
): Promise<{ success: boolean; error?: string }> {
  if (!esDocumentoFirma(doc) || !UUID.test(String(refId))) return { success: false, error: "Enlace no válido" }
  if (doc === "albaran" && (await estadoTokenFirma(refId, token, VALIDEZ_CODIGO_MS.albaran)) === "invalido") {
    return { success: false, error: "Enlace de firma no válido" }
  }
  const datos = await datosDocumento(doc, refId)
  if (!datos) return { success: false, error: "Enlace no válido" }
  if (datos.firmado) return { success: false, error: "Este documento ya está firmado" }

  const r = await comprobarCodigoFirma(doc, refId, codigo)
  if (r.resultado === "ok") {
    await registrarEventoFirma(refId, "codigo_verificado", "cliente", { canal: "whatsapp" }, doc)
    return { success: true }
  }
  if (r.resultado === "incorrecto" || r.resultado === "bloqueado") {
    await registrarEventoFirma(refId, "codigo_incorrecto", "cliente", { restantes: r.restantes ?? 0 }, doc)
  }
  const msg: Record<string, string> = {
    incorrecto: `Código incorrecto. Te quedan ${r.restantes} intentos.`,
    bloqueado: "Has superado el número de intentos. Pide un código nuevo a Tranix.",
    caducado: "El código ha caducado. Pide uno nuevo a Tranix.",
    sin_codigo: "Todavía no se ha enviado ningún código para este documento. Pídelo a Tranix.",
  }
  return { success: false, error: msg[r.resultado] }
}

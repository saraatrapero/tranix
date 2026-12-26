"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { cargarResumenDeuda, type ResumenDeudaConClientes } from "@/lib/deuda-server"
import { getConfiguracionEmpresa } from "./configuracion-empresa-actions"
import { revalidatePath } from "next/cache"

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fechaEs = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { timeZone: "UTC" })
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function getCobros(): Promise<{
  success: boolean
  error?: string
  resumen?: ResumenDeudaConClientes
  ultimosRecordatorios?: Record<string, { fecha: string; canal: string }>
  empresa?: string
}> {
  const __auth = await exigirModulo("facturacion", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  try {
    const resumen = await cargarResumenDeuda()
    const ultimos: Record<string, { fecha: string; canal: string }> = {}
    const supabase = createAdminClient()
    if (supabase) {
      const { data } = await supabase.from("recordatorios_cobro").select("cliente_id, canal, created_at").order("created_at", { ascending: false }).limit(500)
      for (const r of (data as any[]) || []) if (r.cliente_id && !ultimos[r.cliente_id]) ultimos[r.cliente_id] = { fecha: r.created_at, canal: r.canal }
    }
    const { data: empresa } = await getConfiguracionEmpresa()
    return { success: true, resumen, ultimosRecordatorios: ultimos, empresa: (empresa as any)?.nombre_empresa || "Tranix" }
  } catch (e) {
    registrarErrorServidor("[cobros] error", e)
    return { success: false, error: "No se pudo cargar la deuda" }
  }
}

async function registrar(clienteId: string, canal: string, importe: number, facturas: number) {
  const supabase = createAdminClient()
  if (!supabase) return
  await supabase.from("recordatorios_cobro").insert([{ cliente_id: clienteId, canal, importe, facturas }]).then(() => {}, () => {})
}

/** Envía por email un recordatorio con las facturas vencidas de un cliente. */
export async function enviarRecordatorioCliente(clienteId: string): Promise<{ success: boolean; error?: string }> {
  const __auth = await exigirModulo("facturacion", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const resendKey = process.env.RESEND_API_KEY
  if (!resendKey) return { success: false, error: "Falta RESEND_API_KEY para enviar emails" }
  try {
    const resumen = await cargarResumenDeuda()
    const c = resumen.clientes.find((x) => x.cliente_id === clienteId)
    if (!c) return { success: false, error: "Este cliente no tiene deuda" }
    const vencidas = c.facturas.filter((f) => f.diasVencida > 0)
    if (vencidas.length === 0) return { success: false, error: "No tiene facturas vencidas" }
    const email = c.cliente?.email
    if (!email || !EMAIL_RE.test(email)) return { success: false, error: "El cliente no tiene un email válido" }
    const { data: empresa } = await getConfiguracionEmpresa()
    const nombreEmpresa = (empresa as any)?.nombre_empresa || "Tranix"
    const filas = vencidas
      .map((f) => `<tr><td style="padding:4px 8px">${esc(f.numero_factura)}</td><td style="padding:4px 8px">${fechaEs(f.fecha_vencimiento)}</td><td style="padding:4px 8px;text-align:right">${eur(f.importe)}</td></tr>`)
      .join("")
    const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#333">Recordatorio de facturas pendientes</h2>
      <p>Estimado/a ${esc(c.cliente?.nombre)},</p>
      <p>Según nuestros registros, las siguientes facturas han vencido y siguen pendientes de pago:</p>
      <table style="border-collapse:collapse;width:100%"><thead><tr style="background:#f3f3f3"><th style="padding:4px 8px;text-align:left">Factura</th><th style="padding:4px 8px;text-align:left">Vencimiento</th><th style="padding:4px 8px;text-align:right">Importe</th></tr></thead><tbody>${filas}</tbody></table>
      <p><strong>Total vencido: ${eur(c.vencido)}</strong></p>
      <p>Si ya ha realizado el pago, ignore este mensaje o respóndanos con el justificante.</p>
      <p>Atentamente,<br><strong>${esc(nombreEmpresa)}</strong></p></div>`
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || `${nombreEmpresa} <onboarding@resend.dev>`, to: [email], subject: `Recordatorio de pago - ${nombreEmpresa}`, html }),
    })
    if (!r.ok) return { success: false, error: `El servicio de email respondió ${r.status}` }
    await registrar(clienteId, "email", c.vencido, vencidas.length)
    revalidatePath("/cobros")
    return { success: true }
  } catch (e) {
    registrarErrorServidor("[cobros] enviar", e)
    return { success: false, error: "No se pudo enviar el recordatorio" }
  }
}

/** Anota que se ha enviado un recordatorio por WhatsApp (el envío lo hace el usuario desde su móvil/ordenador). */
export async function registrarRecordatorioWhatsApp(clienteId: string, importe: number, facturas: number) {
  const __auth = await exigirModulo("facturacion", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  await registrar(clienteId, "whatsapp", importe, facturas)
  return { success: true }
}

export async function marcarFacturaPagada(facturaId: string): Promise<{ success: boolean; error?: string }> {
  const __auth = await exigirModulo("facturacion", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("facturas").update({ estado: "pagada" }).eq("id", facturaId)
  if (error) return { success: false, error: "No se pudo marcar como pagada" }
  revalidatePath("/cobros")
  revalidatePath("/facturacion")
  return { success: true }
}

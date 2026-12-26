"use server"

import { headers } from "next/headers"
import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { getConfiguracionEmpresa } from "./configuracion-empresa-actions"

const esc = (t: unknown) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string))

const reEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function urlBase(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL
  if (env) return env.replace(/\/$/, "")
  const h = await headers()
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000"
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}

/**
 * Envía al cliente el PDF del presupuesto de una reserva, con el enlace para firmarlo.
 * Si no se indica email, usa el de la reserva. Requiere permiso de edición de reservas.
 */
export async function enviarPresupuestoReserva(
  reservaId: string,
  emailDestino?: string,
): Promise<{ success: boolean; email?: string; error?: string }> {
  const auth = await exigirModulo("reservas", "editar")
  if (!auth.ok) return { success: false, error: auth.error }

  const resendApiKey = process.env.RESEND_API_KEY
  if (!resendApiKey) return { success: false, error: "Servicio de email no configurado (falta RESEND_API_KEY)" }

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Base de datos no configurada" }

  const { data: reserva, error } = await supabase.from("reservas").select("*").eq("id", reservaId).single()
  if (error || !reserva) return { success: false, error: "Reserva no encontrada" }

  let email = (emailDestino || reserva.cliente_email || "").trim().toLowerCase()
  if (!email && reserva.cliente_id) {
    const { data: c } = await supabase.from("clientes").select("email").eq("id", reserva.cliente_id).single()
    email = String(c?.email || "").trim().toLowerCase()
  }
  if (!reEmail.test(email)) return { success: false, error: "La reserva no tiene un email válido del cliente" }

  const base = await urlBase()
  const pdfRes = await fetch(`${base}/api/reservas/${reservaId}/presupuesto`, {
    headers: { "x-internal-token": process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "" },
    cache: "no-store",
  })
  if (!pdfRes.ok || !(pdfRes.headers.get("content-type") || "").includes("pdf")) {
    return { success: false, error: "No se pudo generar el PDF del presupuesto" }
  }
  const pdfBase64 = Buffer.from(await pdfRes.arrayBuffer()).toString("base64")

  const { data: config } = await getConfiguracionEmpresa()
  const empresa = config?.nombre_empresa || "Tranix"
  const numero = reserva.numero_reserva || String(reserva.id).slice(0, 8)
  const firmaUrl = `${process.env.NEXT_PUBLIC_SITE_URL || base}/reservas/presupuesto/firmar/${reserva.id}`

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL || `${empresa} <onboarding@resend.dev>`,
      to: [email],
      ...(config?.email ? { reply_to: config.email } : {}),
      subject: `Presupuesto ${numero}${reserva.nombre_evento ? ` - ${reserva.nombre_evento}` : ""} - ${empresa}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Presupuesto ${esc(numero)}</h2>
          <p>Hola${reserva.cliente_nombre ? ` ${esc(reserva.cliente_nombre)}` : ""}:</p>
          <p>Te adjuntamos el presupuesto${reserva.nombre_evento ? ` para <strong>${esc(reserva.nombre_evento)}</strong>` : ""}.</p>
          <p>Si estás de acuerdo, puedes aceptarlo y firmarlo aquí:</p>
          <p><a href="${esc(firmaUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Revisar y firmar el presupuesto</a></p>
          <p>Para cualquier cambio, responde a este correo.</p>
          <p><strong>${esc(empresa)}</strong></p>
          ${config?.telefono ? `<p>Tel: ${esc(config.telefono)}</p>` : ""}
          ${config?.email ? `<p>Email: ${esc(config.email)}</p>` : ""}
        </div>`,
      attachments: [{ filename: `presupuesto-${numero}.pdf`, content: pdfBase64 }],
    }),
  })
  if (!r.ok) {
    const e = await r.json().catch(() => ({}))
    return { success: false, error: `Error al enviar el email: ${e?.message || "desconocido"}` }
  }
  return { success: true, email }
}

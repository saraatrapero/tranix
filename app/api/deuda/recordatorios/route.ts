import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextResponse } from "next/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { cargarResumenDeuda } from "@/lib/deuda-server"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"

/**
 * Recordatorios de cobro por email (Resend).
 *
 * POST /api/deuda/recordatorios
 * Body (JSON, todo opcional):
 *   enviar:        false por defecto -> SIMULACIÓN: solo devuelve a quién se enviaría.
 *                  Pon true para enviar de verdad.
 *   minDias:       días mínimos de retraso de la factura más antigua (por defecto 7)
 *   clienteIds:    limitar a estos clientes
 *
 * Solo admin verificado. Nunca se ejecuta por cron: enviar emails a clientes
 * requiere una decisión humana. Aún no hay registro de recordatorios enviados,
 * así que evita lanzarlo repetidamente para el mismo día.
 */

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fechaEs = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { timeZone: "UTC" })
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: Request) {
  const usuario = await getUsuarioActual()
  if (!usuario) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  if (!usuario.activo || !usuario.roles?.includes("admin")) {
    return NextResponse.json({ error: "Requiere rol admin" }, { status: 403 })
  }

  let body: any = {}
  try {
    body = await request.json()
  } catch {
    /* cuerpo vacío = simulación con valores por defecto */
  }
  const enviar = body.enviar === true
  const minDias = Number.isFinite(Number(body.minDias)) ? Number(body.minDias) : 7
  const soloClientes: string[] | null = Array.isArray(body.clienteIds) ? body.clienteIds : null

  const resendKey = process.env.RESEND_API_KEY
  if (enviar && !resendKey) {
    return NextResponse.json({ error: "RESEND_API_KEY no configurada" }, { status: 500 })
  }

  let resumen
  try {
    resumen = await cargarResumenDeuda()
  } catch (e) {
    registrarErrorServidor("[Recordatorios] Error cargando deuda:", e)
    return NextResponse.json({ error: "Error consultando facturas" }, { status: 500 })
  }

  const { data: empresa } = await getConfiguracionEmpresa()
  const nombreEmpresa = empresa?.nombre_empresa || "Tranix"

  const destinatarios = resumen.clientes.filter(
    (c) =>
      c.vencido > 0 &&
      c.maxDiasVencida >= minDias &&
      (!soloClientes || (c.cliente_id && soloClientes.includes(c.cliente_id))),
  )

  const resultados: any[] = []
  for (const c of destinatarios) {
    const email = c.cliente?.email
    const vencidas = c.facturas.filter((f) => f.diasVencida > 0)
    const base = {
      cliente: c.cliente?.nombre ?? "(sin nombre)",
      email: email ?? null,
      facturasVencidas: vencidas.length,
      importeVencido: c.vencido,
      diasMaxVencida: c.maxDiasVencida,
    }
    if (!email || !EMAIL_RE.test(email)) {
      resultados.push({ ...base, estado: "sin_email_valido" })
      continue
    }
    if (!enviar) {
      resultados.push({ ...base, estado: "simulado" })
      continue
    }

    const filas = vencidas
      .map(
        (f) =>
          `<tr><td style="padding:4px 8px">${esc(f.numero_factura)}</td><td style="padding:4px 8px">${fechaEs(f.fecha_vencimiento)}</td><td style="padding:4px 8px;text-align:right">${eur(f.importe)}</td></tr>`,
      )
      .join("")
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color:#333;">Recordatorio de facturas pendientes</h2>
        <p>Estimado/a ${esc(c.cliente?.nombre)},</p>
        <p>Según nuestros registros, las siguientes facturas han vencido y siguen pendientes de pago:</p>
        <table style="border-collapse:collapse;width:100%"><thead><tr style="background:#f3f3f3"><th style="padding:4px 8px;text-align:left">Factura</th><th style="padding:4px 8px;text-align:left">Vencimiento</th><th style="padding:4px 8px;text-align:right">Importe</th></tr></thead><tbody>${filas}</tbody></table>
        <p><strong>Total vencido: ${eur(c.vencido)}</strong></p>
        <p>Si ya ha realizado el pago, por favor ignore este mensaje o respóndanos con el justificante. Si tiene cualquier duda, estamos a su disposición.</p>
        <p>Atentamente,<br><strong>${esc(nombreEmpresa)}</strong></p>
        ${empresa?.telefono ? `<p>Tel: ${esc(empresa.telefono)}</p>` : ""}
        ${empresa?.email ? `<p>Email: ${esc(empresa.email)}</p>` : ""}
      </div>`

    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || `${nombreEmpresa} <onboarding@resend.dev>`,
          to: [email],
          subject: `Recordatorio de pago - ${nombreEmpresa}`,
          html,
        }),
      })
      resultados.push({ ...base, estado: r.ok ? "enviado" : `error_${r.status}` })
    } catch (e) {
      registrarErrorServidor("[Recordatorios] Error enviando:", e)
      resultados.push({ ...base, estado: "error_red" })
    }
  }

  return NextResponse.json({
    modo: enviar ? "envio" : "simulacion",
    minDias,
    total: resultados.length,
    enviados: resultados.filter((r) => r.estado === "enviado").length,
    resultados,
  })
}

export const dynamic = "force-dynamic"

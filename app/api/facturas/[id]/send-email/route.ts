import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { tienePermiso } from "@/lib/auth-helpers"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"

const esc = (t: unknown) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string))

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: facturaId } = await params

  if (!(await tienePermiso("facturacion", "ver"))) {
    return NextResponse.json({ error: "No tienes permiso para enviar facturas" }, { status: 403 })
  }

  try {
    const { email } = await request.json()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Email no válido" }, { status: 400 })
    }

    const resendApiKey = process.env.RESEND_API_KEY
    if (!resendApiKey) {
      return NextResponse.json({ error: "Servicio de email no configurado (falta RESEND_API_KEY)" }, { status: 500 })
    }

    const supabase = createAdminClient()
    if (!supabase) return NextResponse.json({ error: "Base de datos no configurada" }, { status: 500 })

    const { data: factura, error } = await supabase.from("facturas").select("*").eq("id", facturaId).single()
    if (error || !factura) return NextResponse.json({ error: "Factura no encontrada" }, { status: 404 })

    const { data: configEmpresa } = await getConfiguracionEmpresa()
    const nombreEmpresa = configEmpresa?.nombre_empresa || "Tranix"

    // PDF generado por nuestra propia API (llamada interna autenticada con el token del servidor)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    const pdfResponse = await fetch(`${baseUrl}/api/facturas/${facturaId}/pdf`, {
      headers: { "x-internal-token": process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "" },
    })
    if (!pdfResponse.ok || !(pdfResponse.headers.get("content-type") || "").includes("pdf")) {
      return NextResponse.json({ error: "No se pudo generar el PDF de la factura" }, { status: 500 })
    }
    const pdfBase64 = Buffer.from(await pdfResponse.arrayBuffer()).toString("base64")

    const total = Number(factura.total) || 0
    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || `${nombreEmpresa} <onboarding@resend.dev>`,
        to: [email],
        subject: `Factura ${factura.numero_factura} - ${nombreEmpresa}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Factura ${esc(factura.numero_factura)}</h2>
            <p>Estimado/a cliente,</p>
            <p>Adjuntamos la factura ${esc(factura.numero_factura)} por importe de <strong>${total.toLocaleString("es-ES", { minimumFractionDigits: 2 })} €</strong>.</p>
            ${factura.fecha_vencimiento ? `<p><strong>Vencimiento:</strong> ${new Date(factura.fecha_vencimiento).toLocaleDateString("es-ES")}</p>` : ""}
            <p>Gracias por confiar en nosotros.</p>
            <p><strong>${esc(nombreEmpresa)}</strong></p>
            ${configEmpresa?.telefono ? `<p>Tel: ${esc(configEmpresa.telefono)}</p>` : ""}
            ${configEmpresa?.email ? `<p>Email: ${esc(configEmpresa.email)}</p>` : ""}
          </div>`,
        attachments: [{ filename: `factura-${factura.numero_factura}.pdf`, content: pdfBase64 }],
      }),
    })

    if (!resendResponse.ok) {
      const errorData = await resendResponse.json().catch(() => ({}))
      return NextResponse.json({ error: `Error al enviar el email: ${errorData.message || "desconocido"}` }, { status: 500 })
    }
    const data = await resendResponse.json()
    return NextResponse.json({ success: true, emailId: data.id })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Error al enviar la factura" }, { status: 500 })
  }
}

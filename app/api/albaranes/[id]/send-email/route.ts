import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { accesoFirma, msgAcceso } from "@/lib/firma-acceso"
import { registrarEventoFirma } from "@/lib/firma-evidencias"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: albaranId } = await params

  // Solo con el token del enlace de firma o con sesión de facturación
  const tokenFirma = request.headers.get("x-firma-token")
  const acceso = await accesoFirma(albaranId, tokenFirma, true)
  if (acceso !== "ok") {
    return NextResponse.json({ error: msgAcceso(acceso) }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { email } = body

    if (!email) {
      return NextResponse.json(
        { error: "Email es requerido" },
        { status: 400 }
      )
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Formato de email inválido" },
        { status: 400 }
      )
    }

    // Verificar que tenemos la API key de Resend
    const resendApiKey = process.env.RESEND_API_KEY
    if (!resendApiKey) {
      registrarErrorServidor("[SendEmail] RESEND_API_KEY no configurada")
      return NextResponse.json(
        { error: "Servicio de email no configurado. Contacte al administrador." },
        { status: 500 }
      )
    }

    // Obtener datos del albarán
    const supabase = createAdminClient()
    if (!supabase) {
      return NextResponse.json(
        { error: "Error de configuración de base de datos" },
        { status: 500 }
      )
    }

    const { data: albaran, error: albError } = await supabase
      .from("albaranes")
      .select("*, pedido:pedidos (*)")
      .eq("id", albaranId)
      .single()

    if (albError || !albaran) {
      return NextResponse.json(
        { error: "Albarán no encontrado" },
        { status: 404 }
      )
    }

    // Obtener configuración de empresa
    const { data: configEmpresa } = await getConfiguracionEmpresa()
    const nombreEmpresa = configEmpresa?.nombre_empresa || "Tranix"

    // Generar el PDF llamando a nuestra propia API
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    const pdfResponse = await fetch(`${baseUrl}/api/albaranes/${albaranId}/pdf`, {
      headers: { "x-internal-token": process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "" },
    })
    
    if (!pdfResponse.ok || !(pdfResponse.headers.get("content-type") || "").includes("pdf")) {
      registrarErrorServidor("[SendEmail] Error generando PDF:", pdfResponse.status)
      return NextResponse.json(
        { error: "Error al generar el PDF del albarán" },
        { status: 500 }
      )
    }

    const pdfBuffer = await pdfResponse.arrayBuffer()
    const pdfBase64 = Buffer.from(pdfBuffer).toString("base64")

    // Enviar email con Resend
    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || `${nombreEmpresa} <onboarding@resend.dev>`,
        to: [email],
        subject: `Albarán ${albaran.numero_albaran || albaranId} - ${nombreEmpresa}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Albarán ${albaran.numero_albaran || ''}</h2>
            <p>Estimado/a cliente,</p>
            <p>Adjunto encontrará el albarán correspondiente a su ${albaran.tipo === 'entrega' ? 'entrega' : albaran.tipo === 'recogida' ? 'recogida' : 'servicio'}.</p>
            ${albaran.fecha_entrega ? `<p><strong>Fecha:</strong> ${new Date(albaran.fecha_entrega).toLocaleDateString('es-ES')}</p>` : ''}
            ${albaran.direccion_entrega ? `<p><strong>Dirección:</strong> ${albaran.direccion_entrega}</p>` : ''}
            <p>Gracias por confiar en nosotros.</p>
            <br>
            <p>Atentamente,</p>
            <p><strong>${nombreEmpresa}</strong></p>
            ${configEmpresa?.telefono ? `<p>Tel: ${configEmpresa.telefono}</p>` : ''}
            ${configEmpresa?.email ? `<p>Email: ${configEmpresa.email}</p>` : ''}
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
            <p style="font-size: 12px; color: #666;">Este email ha sido enviado automáticamente. Por favor, no responda a este mensaje.</p>
          </div>
        `,
        attachments: [
          {
            filename: `albaran-${albaran.numero_albaran || albaranId}.pdf`,
            content: pdfBase64,
          },
        ],
      }),
    })

    if (!resendResponse.ok) {
      const errorData = await resendResponse.json()
      registrarErrorServidor("[SendEmail] Error de Resend:", errorData)
      return NextResponse.json(
        { error: `Error al enviar email: ${errorData.message || 'Error desconocido'}` },
        { status: 500 }
      )
    }

    const resendData = await resendResponse.json()
    logger.log("[SendEmail] Email enviado correctamente:", resendData.id)
    await registrarEventoFirma(albaranId, "email_enviado", "sistema", { destinatario: email, proveedor: "Resend", id_proveedor: resendData.id, estado: "enviado" })

    return NextResponse.json({
      success: true,
      message: "Email enviado correctamente",
      emailId: resendData.id,
    })

  } catch (error: any) {
    registrarErrorServidor("[SendEmail] Error:", error)
    return NextResponse.json(
      { error: error.message || "Error al enviar el email" },
      { status: 500 }
    )
  }
}

import { NextRequest } from "next/server"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  console.log("[PDF] ===== INICIO: Generando PDF de albarán =====")
  console.log("[PDF] Request URL:", _req.url)
  console.log("[PDF] Request method:", _req.method)
  
  const { id: albaranId } = await params
  console.log("[PDF] Albarán ID recibido:", albaranId)

  // Verificar si Supabase está configurado
  if (!shouldUseSupabase()) {
    console.log("[PDF] Modo demo - generando PDF de prueba")
    return generateDemoPDF(albaranId)
  }

  let supabase
  try {
    supabase = createAdminClient()
  } catch (error) {
    console.error("[PDF] Error al crear cliente Supabase:", error)
    console.log("[PDF] Fallback a modo demo")
    return generateDemoPDF(albaranId)
  }

  // 1) Cargar detalle
  const { data: albaran, error: albError } = await supabase
    .from("albaranes")
    .select("*, pedido:pedidos (*)")
    .eq("id", albaranId)
    .single()

  if (albError || !albaran) {
    console.error("[PDF] Error al obtener albarán:", albError)
    return new Response("Albarán no encontrado", { status: 404 })
  }
  
  console.log("[PDF] Albarán encontrado:", {
    numero: albaran.numero_albaran,
    pedido_id: albaran.pedido_id,
    tipo: albaran.tipo
  })

  let cliente: any = null
  if (albaran?.pedido?.cliente_id) {
    const { data: c } = await supabase
      .from("usuarios")
      .select("id, nombre, apellidos, email, telefono, empresa, nif, calle, ciudad, codigo_postal")
      .eq("id", albaran.pedido.cliente_id)
      .single()
    cliente = c
  }

  const { data: items } = await supabase
    .from("items_pedido")
    .select("articulo_nombre, cantidad, precio_unitario")
    .eq("pedido_id", albaran.pedido_id)
  
  console.log("[PDF] Items encontrados:", items?.length || 0)

  // 2) Crear PDF
  console.log("[PDF] Generando documento PDF...")
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595.28, 841.89]) // A4 portrait
  const { width } = page.getSize()
  const margin = 40

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  let y = 800
  const drawText = (text: string, x: number, yPos: number, options: { size?: number; bold?: boolean } = {}) => {
    page.drawText(text, {
      x,
      y: yPos,
      size: options.size || 11,
      font: options.bold ? fontBold : font,
      color: rgb(0, 0, 0),
    })
  }

  // Header
  drawText("ALBARÁN", margin, y, { size: 18, bold: true })
  y -= 22
  drawText(`Número: ${albaran.numero_albaran}`, margin, y)
  y -= 16
  drawText(`Tipo: ${albaran.tipo}`, margin, y)
  y -= 16
  drawText(`Fecha emisión: ${albaran.fecha_emision || ""}`, margin, y)
  y -= 16
  drawText(`Fecha entrega/recogida: ${albaran.fecha_entrega || ""}`, margin, y)

  // Cliente
  y -= 28
  drawText("Cliente", margin, y, { bold: true })
  y -= 16
  drawText(`${cliente?.nombre || ""}${cliente?.apellidos ? " " + cliente.apellidos : ""}`, margin, y)
  y -= 14
  drawText(`${cliente?.empresa || ""}`, margin, y)
  y -= 14
  drawText(`${cliente?.nif ? "NIF: " + cliente.nif : ""}`, margin, y)
  y -= 14
  drawText(`${cliente?.email || ""}  ${cliente?.telefono || ""}`, margin, y)
  y -= 14
  drawText(`${cliente?.calle || ""} ${cliente?.codigo_postal || ""} ${cliente?.ciudad || ""}`, margin, y)

  // Dirección entrega
  y -= 24
  drawText("Dirección de entrega", margin, y, { bold: true })
  y -= 16
  drawText(`${albaran.direccion_entrega || ""}`, margin, y)

  // Items
  y -= 28
  drawText("Artículos", margin, y, { bold: true })
  y -= 16
  const itemsList = items || []
  for (const it of itemsList) {
    drawText(`- ${it.articulo_nombre}  x${it.cantidad}  (${Number(it.precio_unitario || 0).toFixed(2)} € u.)`, margin, y)
    y -= 14
    if (y < 120) {
      // nueva página si falta espacio para firma
      y = 800
      pdfDoc.addPage(page)
    }
  }

  // Observaciones
  y -= 18
  drawText("Observaciones", margin, y, { bold: true })
  y -= 14
  const obs = (albaran.observaciones || "").toString()
  const wrap = (text: string, maxWidth: number) => {
    const words = text.split(/\s+/)
    let line = ""
    const lines: string[] = []
    for (const w of words) {
      const test = line ? line + " " + w : w
      if (font.widthOfTextAtSize(test, 11) > maxWidth) {
        if (line) lines.push(line)
        line = w
      } else {
        line = test
      }
    }
    if (line) lines.push(line)
    return lines
  }
  const obsLines = wrap(obs, width - margin * 2)
  for (const l of obsLines) {
    drawText(l, margin, y)
    y -= 14
  }

  // Firma
  y -= 10
  drawText("Firma del cliente", margin, y, { bold: true })
  y -= 120
  try {
    if (albaran.firma_cliente) {
      const parsed = JSON.parse(albaran.firma_cliente)
      const dataUrl: string | undefined = parsed?.firma
      if (dataUrl && dataUrl.startsWith("data:image/")) {
        const bin = Buffer.from(dataUrl.split(",")[1], "base64")
        let img
        if (dataUrl.includes("image/png")) img = await pdfDoc.embedPng(bin)
        else img = await pdfDoc.embedJpg(bin)
        const dims = img.scale(0.5)
        page.drawImage(img, { x: margin, y, width: dims.width, height: dims.height })
      }
      drawText(`${parsed?.nombre || ""}  ${parsed?.dni || ""}`, margin, y - 16)
    } else {
      drawText("Pendiente de firma", margin, y)
    }
  } catch {
    drawText("(Firma no disponible)", margin, y)
  }

  const pdfBytes = await pdfDoc.save()
  console.log("[PDF] PDF generado exitosamente, tamaño:", pdfBytes.length, "bytes")
  
  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="albaran-${albaran.numero_albaran || albaran.id}.pdf"`,
  })
  return new Response(pdfBytes, { status: 200, headers })
}

// Función para generar PDF de prueba en modo demo
async function generateDemoPDF(albaranId: string) {
  console.log("[PDF] Generando PDF de demostración para albarán:", albaranId)
  
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595.28, 841.89]) // A4
  const { width } = page.getSize()
  const margin = 40

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  let y = 800
  const drawText = (text: string, x: number, yPos: number, options: { size?: number; bold?: boolean } = {}) => {
    page.drawText(text, {
      x,
      y: yPos,
      size: options.size || 11,
      font: options.bold ? fontBold : font,
      color: rgb(0, 0, 0),
    })
  }

  // Header
  drawText("ALBARÁN DE DEMOSTRACIÓN", margin, y, { size: 18, bold: true })
  y -= 22
  drawText(`Número: ALB-DEMO-${albaranId}`, margin, y)
  y -= 16
  drawText(`Tipo: Entrega`, margin, y)
  y -= 16
  drawText(`Fecha emisión: ${new Date().toLocaleDateString('es-ES')}`, margin, y)
  y -= 16
  drawText(`ID: ${albaranId}`, margin, y)

  // Cliente
  y -= 28
  drawText("Cliente", margin, y, { bold: true })
  y -= 16
  drawText("Cliente de Demostración S.L.", margin, y)
  y -= 14
  drawText("NIF: B12345678", margin, y)
  y -= 14
  drawText("demo@ejemplo.com  +34 600 000 000", margin, y)
  y -= 14
  drawText("Calle Ejemplo 123, 28001 Madrid", margin, y)

  // Dirección entrega
  y -= 24
  drawText("Dirección de entrega", margin, y, { bold: true })
  y -= 16
  drawText("Calle Ejemplo 123, 28001 Madrid, España", margin, y)

  // Items de demostración
  y -= 28
  drawText("Artículos", margin, y, { bold: true })
  y -= 16
  drawText("- Mesa plegable x2 (50.00 € u.)", margin, y)
  y -= 14
  drawText("- Silla apilable x8 (15.00 € u.)", margin, y)
  y -= 14
  drawText("- Carpa 3x3m x1 (120.00 € u.)", margin, y)

  // Observaciones
  y -= 24
  drawText("Observaciones", margin, y, { bold: true })
  y -= 14
  drawText("Este es un PDF de demostración generado en modo sin conexión a base de datos.", margin, y, { size: 10 })
  y -= 12
  drawText("Para ver datos reales, configura las credenciales de Supabase en el archivo .env.local", margin, y, { size: 10 })

  // Firma
  y -= 40
  drawText("Firma del cliente", margin, y, { bold: true })
  y -= 16
  drawText("Pendiente de firma", margin, y)

  // Footer
  y -= 60
  drawText("MODO DEMOSTRACIÓN", width / 2 - 50, y, { size: 10, bold: true })

  const pdfBytes = await pdfDoc.save()
  console.log("[PDF] PDF de demostración generado, tamaño:", pdfBytes.length, "bytes")
  
  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="albaran-demo-${albaranId}.pdf"`,
  })
  
  return new Response(pdfBytes, { status: 200, headers })
}

import { NextRequest, NextResponse } from "next/server"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-actions"

interface LineaFactura {
  descripcion: string
  cantidad: number
  precio_unitario: number
  subtotal: number
}

interface FacturaData {
  id: string
  numero_factura: string
  fecha_emision: string
  fecha_vencimiento: string
  estado: string
  subtotal: number
  iva: number
  total: number
  cliente?: {
    nombre?: string
    empresa?: string
    cif?: string
    telefono?: string
    email?: string
    calle?: string
    ciudad?: string
    codigo_postal?: string
  }
  lineas?: LineaFactura[]
}

/**
 * GET /api/facturas/[id]/pdf
 * Genera PDF de factura con layout personalizado:
 * - Cabecera gris: Logo (izquierda) + Datos de factura (derecha)
 * - Área blanca: Datos empresa (izquierda) + Datos cliente (derecha)
 * - Tabla de conceptos CON precios
 * - Totales con IVA
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const facturaId = params.id

    // 1. Obtener datos de la factura
    const facturaData = await obtenerFactura(facturaId)
    if (!facturaData) {
      return NextResponse.json({ error: "Factura no encontrada" }, { status: 404 })
    }

    // 2. Obtener configuración de empresa
    const configResult = await getConfiguracionEmpresa()
    const config = configResult.success ? configResult.data : null

    // 3. Generar PDF
    const pdfBytes = await generarFacturaPDF(facturaData, config)

    // 4. Retornar PDF
    return new NextResponse(pdfBytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Factura_${facturaData.numero_factura}.pdf"`,
      },
    })
  } catch (error) {
    console.error("Error generando PDF de factura:", error)
    return NextResponse.json({ error: "Error al generar el PDF" }, { status: 500 })
  }
}

async function obtenerFactura(id: string): Promise<FacturaData | null> {
  if (!shouldUseSupabase()) {
    // Modo mock - retornar datos de ejemplo
    return {
      id,
      numero_factura: "FAC-2025-001",
      fecha_emision: new Date().toISOString().split("T")[0],
      fecha_vencimiento: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      estado: "pendiente",
      subtotal: 1000,
      iva: 210,
      total: 1210,
      cliente: {
        nombre: "Cliente Demo",
        empresa: "Empresa Demo SL",
        cif: "B12345678",
        telefono: "600000000",
        email: "cliente@example.com",
        calle: "Calle Demo 123",
        ciudad: "Madrid",
        codigo_postal: "28001",
      },
      lineas: [
        { descripcion: "Sillas plegables", cantidad: 50, precio_unitario: 15, subtotal: 750 },
        { descripcion: "Mesas redondas", cantidad: 10, precio_unitario: 25, subtotal: 250 },
      ],
    }
  }

  const supabase = createAdminClient()
  if (!supabase) return null

  try {
    // Obtener factura con cliente
    const { data: factura, error: facturaError } = await supabase
      .from("facturas")
      .select("*, cliente:clientes(*)")
      .eq("id", id)
      .single()

    if (facturaError || !factura) return null

    // Obtener líneas de factura
    const { data: lineas } = await supabase
      .from("lineas_factura")
      .select("descripcion, cantidad, precio_unitario, subtotal")
      .eq("factura_id", id)

    return {
      id: factura.id,
      numero_factura: factura.numero_factura,
      fecha_emision: factura.fecha_emision,
      fecha_vencimiento: factura.fecha_vencimiento,
      estado: factura.estado,
      subtotal: factura.subtotal || 0,
      iva: factura.iva || 0,
      total: factura.total || 0,
      cliente: factura.cliente
        ? {
            nombre: factura.cliente.nombre,
            empresa: factura.cliente.empresa,
            cif: factura.cliente.cif,
            telefono: factura.cliente.telefono,
            email: factura.cliente.email,
            calle: factura.cliente.calle,
            ciudad: factura.cliente.ciudad,
            codigo_postal: factura.cliente.codigo_postal,
          }
        : undefined,
      lineas: lineas || [],
    }
  } catch (error) {
    console.error("Error obteniendo factura:", error)
    return null
  }
}

async function generarFacturaPDF(factura: FacturaData, config: any): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595, 842]) // A4
  const { width, height } = page.getSize()

  // Fuentes
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica)

  // Colores
  const grayHeader = rgb(0.95, 0.95, 0.95)
  const darkGray = rgb(0.3, 0.3, 0.3)
  const black = rgb(0, 0, 0)
  const lightGray = rgb(0.9, 0.9, 0.9)

  const margin = 40
  let y = height - margin

  // ==========================================
  // CABECERA GRIS: Logo (izquierda) + Datos de factura (derecha)
  // ==========================================
  const headerHeight = 100
  page.drawRectangle({
    x: margin,
    y: y - headerHeight,
    width: width - 2 * margin,
    height: headerHeight,
    color: grayHeader,
  })

  // Logo (izquierda)
  let logoWidth = 0
  if (config?.logo_url) {
    try {
      const logoResponse = await fetch(config.logo_url)
      const logoBuffer = await logoResponse.arrayBuffer()
      const logoBytes = new Uint8Array(logoBuffer)

      let logoImage
      if (config.logo_url.toLowerCase().includes(".png")) {
        logoImage = await pdfDoc.embedPng(logoBytes)
      } else {
        logoImage = await pdfDoc.embedJpg(logoBytes)
      }

      const logoMaxWidth = 150
      const logoMaxHeight = 80
      const logoDims = logoImage.scale(1)
      const logoScale = Math.min(logoMaxWidth / logoDims.width, logoMaxHeight / logoDims.height, 1)

      logoWidth = logoDims.width * logoScale
      const logoHeight = logoDims.height * logoScale

      page.drawImage(logoImage, {
        x: margin + 10,
        y: y - headerHeight + (headerHeight - logoHeight) / 2,
        width: logoWidth,
        height: logoHeight,
      })
    } catch (error) {
      console.error("Error cargando logo:", error)
    }
  }

  // Datos de factura (derecha)
  const facturaDataX = width - margin - 200
  let facturaY = y - 25

  page.drawText("FACTURA", {
    x: facturaDataX,
    y: facturaY,
    size: 18,
    font: fontBold,
    color: black,
  })
  facturaY -= 25

  page.drawText(`Nº: ${factura.numero_factura}`, {
    x: facturaDataX,
    y: facturaY,
    size: 11,
    font: fontRegular,
    color: darkGray,
  })
  facturaY -= 18

  page.drawText(`Fecha: ${formatDate(factura.fecha_emision)}`, {
    x: facturaDataX,
    y: facturaY,
    size: 10,
    font: fontRegular,
    color: darkGray,
  })
  facturaY -= 15

  page.drawText(`Vencimiento: ${formatDate(factura.fecha_vencimiento)}`, {
    x: facturaDataX,
    y: facturaY,
    size: 10,
    font: fontRegular,
    color: darkGray,
  })

  y -= headerHeight + 30

  // ==========================================
  // ÁREA BLANCA: Datos empresa (izquierda) + Datos cliente (derecha)
  // ==========================================
  const columnWidth = (width - 2 * margin - 20) / 2
  const empresaX = margin
  const clienteX = margin + columnWidth + 20

  // Datos empresa (izquierda)
  let empresaY = y

  page.drawText("DATOS DEL EMISOR", {
    x: empresaX,
    y: empresaY,
    size: 11,
    font: fontBold,
    color: black,
  })
  empresaY -= 20

  if (config?.nombre_empresa) {
    page.drawText(config.nombre_empresa, {
      x: empresaX,
      y: empresaY,
      size: 10,
      font: fontBold,
      color: darkGray,
    })
    empresaY -= 15
  }

  if (config?.cif) {
    page.drawText(`CIF: ${config.cif}`, {
      x: empresaX,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    empresaY -= 14
  }

  if (config?.direccion) {
    const direccionLines = wrapText(config.direccion, columnWidth - 10, fontRegular, 9)
    for (const line of direccionLines) {
      page.drawText(line, {
        x: empresaX,
        y: empresaY,
        size: 9,
        font: fontRegular,
        color: darkGray,
      })
      empresaY -= 14
    }
  }

  if (config?.telefono) {
    page.drawText(`Tel: ${config.telefono}`, {
      x: empresaX,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    empresaY -= 14
  }

  if (config?.email) {
    page.drawText(`Email: ${config.email}`, {
      x: empresaX,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    empresaY -= 14
  }

  // Datos cliente (derecha)
  let clienteY = y

  page.drawText("DATOS DEL CLIENTE", {
    x: clienteX,
    y: clienteY,
    size: 11,
    font: fontBold,
    color: black,
  })
  clienteY -= 20

  if (factura.cliente?.nombre) {
    page.drawText(factura.cliente.nombre, {
      x: clienteX,
      y: clienteY,
      size: 10,
      font: fontBold,
      color: darkGray,
    })
    clienteY -= 15
  }

  if (factura.cliente?.empresa) {
    page.drawText(factura.cliente.empresa, {
      x: clienteX,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 14
  }

  if (factura.cliente?.cif) {
    page.drawText(`CIF: ${factura.cliente.cif}`, {
      x: clienteX,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 14
  }

  if (factura.cliente?.calle || factura.cliente?.ciudad || factura.cliente?.codigo_postal) {
    const direccion = [
      factura.cliente.calle,
      factura.cliente.codigo_postal,
      factura.cliente.ciudad,
    ]
      .filter(Boolean)
      .join(", ")

    const direccionLines = wrapText(direccion, columnWidth - 10, fontRegular, 9)
    for (const line of direccionLines) {
      page.drawText(line, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font: fontRegular,
        color: darkGray,
      })
      clienteY -= 14
    }
  }

  if (factura.cliente?.telefono) {
    page.drawText(`Tel: ${factura.cliente.telefono}`, {
      x: clienteX,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 14
  }

  if (factura.cliente?.email) {
    page.drawText(`Email: ${factura.cliente.email}`, {
      x: clienteX,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 14
  }

  y = Math.min(empresaY, clienteY) - 30

  // ==========================================
  // TABLA DE CONCEPTOS CON PRECIOS
  // ==========================================
  page.drawText("DETALLE DE LA FACTURA", {
    x: margin,
    y: y,
    size: 11,
    font: fontBold,
    color: black,
  })
  y -= 25

  // Cabecera de tabla
  const tableTop = y
  const colDescripcion = margin
  const colCantidad = margin + 280
  const colPrecio = margin + 350
  const colSubtotal = margin + 440

  page.drawRectangle({
    x: margin,
    y: y - 20,
    width: width - 2 * margin,
    height: 20,
    color: lightGray,
  })

  page.drawText("Descripción", {
    x: colDescripcion + 5,
    y: y - 15,
    size: 10,
    font: fontBold,
    color: black,
  })

  page.drawText("Cantidad", {
    x: colCantidad,
    y: y - 15,
    size: 10,
    font: fontBold,
    color: black,
  })

  page.drawText("Precio €", {
    x: colPrecio,
    y: y - 15,
    size: 10,
    font: fontBold,
    color: black,
  })

  page.drawText("Subtotal €", {
    x: colSubtotal,
    y: y - 15,
    size: 10,
    font: fontBold,
    color: black,
  })

  y -= 25

  // Líneas de factura
  const lineas = factura.lineas || []
  for (const linea of lineas) {
    page.drawText(truncateText(linea.descripcion, 40), {
      x: colDescripcion + 5,
      y,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })

    page.drawText(linea.cantidad.toString(), {
      x: colCantidad + 20,
      y,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })

    page.drawText(linea.precio_unitario.toFixed(2), {
      x: colPrecio + 10,
      y,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })

    page.drawText(linea.subtotal.toFixed(2), {
      x: colSubtotal + 10,
      y,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })

    y -= 18
  }

  y -= 10

  // Línea separadora antes de totales
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: lightGray,
  })

  y -= 20

  // ==========================================
  // TOTALES
  // ==========================================
  const totalesX = width - margin - 150

  page.drawText("Subtotal:", {
    x: totalesX,
    y,
    size: 10,
    font: fontRegular,
    color: darkGray,
  })

  page.drawText(`€${factura.subtotal.toFixed(2)}`, {
    x: totalesX + 100,
    y,
    size: 10,
    font: fontRegular,
    color: darkGray,
  })

  y -= 18

  page.drawText("IVA (21%):", {
    x: totalesX,
    y,
    size: 10,
    font: fontRegular,
    color: darkGray,
  })

  page.drawText(`€${factura.iva.toFixed(2)}`, {
    x: totalesX + 100,
    y,
    size: 10,
    font: fontRegular,
    color: darkGray,
  })

  y -= 25

  page.drawRectangle({
    x: totalesX - 10,
    y: y - 5,
    width: 160,
    height: 25,
    color: lightGray,
  })

  page.drawText("TOTAL:", {
    x: totalesX,
    y,
    size: 12,
    font: fontBold,
    color: black,
  })

  page.drawText(`€${factura.total.toFixed(2)}`, {
    x: totalesX + 100,
    y,
    size: 12,
    font: fontBold,
    color: black,
  })

  y -= 40

  // ==========================================
  // PIE DE PÁGINA
  // ==========================================
  if (y > 100) {
    page.drawText("Condiciones de pago:", {
      x: margin,
      y,
      size: 9,
      font: fontBold,
      color: darkGray,
    })
    y -= 15

    page.drawText(`Vencimiento: ${formatDate(factura.fecha_vencimiento)}`, {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    y -= 12

    page.drawText("Transferencia bancaria a la cuenta indicada.", {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
  }

  // Número de página y fecha de generación
  const footerY = 30
  page.drawText(`Factura generada el ${formatDate(new Date().toISOString().split("T")[0])}`, {
    x: margin,
    y: footerY,
    size: 8,
    font: fontRegular,
    color: rgb(0.6, 0.6, 0.6),
  })

  page.drawText("Página 1 de 1", {
    x: width - margin - 60,
    y: footerY,
    size: 8,
    font: fontRegular,
    color: rgb(0.6, 0.6, 0.6),
  })

  return await pdfDoc.save()
}

// ==========================================
// UTILIDADES
// ==========================================
function formatDate(dateStr: string): string {
  try {
    const date = new Date(dateStr)
    return date.toLocaleDateString("es-ES", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
  } catch {
    return dateStr
  }
}

function wrapText(text: string, maxWidth: number, font: any, size: number): string[] {
  const words = text.split(" ")
  const lines: string[] = []
  let currentLine = ""

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word
    const testWidth = font.widthOfTextAtSize(testLine, size)

    if (testWidth > maxWidth && currentLine) {
      lines.push(currentLine)
      currentLine = word
    } else {
      currentLine = testLine
    }
  }

  if (currentLine) {
    lines.push(currentLine)
  }

  return lines
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.substring(0, maxLength - 3) + "..."
}

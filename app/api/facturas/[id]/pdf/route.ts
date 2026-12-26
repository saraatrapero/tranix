import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextRequest, NextResponse } from "next/server"
import { etiquetaIva, tipoDesdeImportes } from "@/lib/iva"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"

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
  tipo_iva?: number
  motivo_exencion?: string | null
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
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const facturaId = (await params).id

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
    registrarErrorServidor("Error generando PDF de factura:", error)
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
    // Obtener factura
    const { data: factura, error: facturaError } = await supabase
      .from("facturas")
      .select("*")
      .eq("id", id)
      .single()

    if (facturaError || !factura) {
      registrarErrorServidor('[PDF Factura] Error obteniendo factura:', facturaError)
      return null
    }

    logger.log('[PDF Factura] Factura obtenida:', factura.numero_factura)

    // Obtener cliente por separado
    let clienteData = null
    if (factura.cliente_id) {
      const { data: cliente, error: clienteError } = await supabase
        .from("clientes")
        .select("*")
        .eq("id", factura.cliente_id)
        .single()

      if (!clienteError && cliente) {
        clienteData = cliente
        logger.log('[PDF Factura] Cliente obtenido:', cliente.nombre)
      } else {
        registrarErrorServidor('[PDF Factura] Error obteniendo cliente:', clienteError)
      }
    }

    // Obtener líneas de factura
    const { data: lineas } = await supabase
      .from("lineas_factura")
      .select("descripcion, cantidad, precio_unitario, subtotal")
      .eq("factura_id", id)

    logger.log('[PDF Factura] Líneas obtenidas:', lineas?.length || 0)

    return {
      id: factura.id,
      numero_factura: factura.numero_factura,
      fecha_emision: factura.fecha_emision,
      fecha_vencimiento: factura.fecha_vencimiento,
      estado: factura.estado,
      subtotal: factura.subtotal || 0,
      iva: factura.iva || 0,
      total: factura.total || 0,
      tipo_iva: factura.tipo_iva ?? tipoDesdeImportes(Number(factura.subtotal || 0), Number(factura.iva || 0)),
      motivo_exencion: factura.motivo_exencion || null,
      cliente: clienteData
        ? {
            nombre: clienteData.nombre,
            empresa: clienteData.empresa,
            cif: clienteData.nif,
            telefono: clienteData.telefono,
            email: clienteData.email,
            calle: clienteData.calle,
            ciudad: clienteData.ciudad,
            codigo_postal: clienteData.codigo_postal,
          }
        : undefined,
      lineas: lineas || [],
    }
  } catch (error) {
    registrarErrorServidor("Error obteniendo factura:", error)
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
    x: 0,
    y: height - headerHeight,
    width: width,
    height: headerHeight,
    color: grayHeader,
  })

  // LOGO IZQUIERDA - Ocupa todo el alto de la zona gris
  let logoWidth = 150
  if (config?.logo_url) {
    try {
      let logoImage
      if (config.logo_url.startsWith('data:image/')) {
        const base64Data = config.logo_url.split(',')[1]
        const logoBytes = Buffer.from(base64Data, 'base64')

        if (config.logo_url.includes('image/png')) {
          logoImage = await pdfDoc.embedPng(logoBytes)
        } else if (config.logo_url.includes('image/jpeg') || config.logo_url.includes('image/jpg')) {
          logoImage = await pdfDoc.embedJpg(logoBytes)
        }
      } else {
        // URL externa
        const logoResponse = await fetch(config.logo_url)
        const logoBuffer = await logoResponse.arrayBuffer()
        const logoBytes = new Uint8Array(logoBuffer)

        if (config.logo_url.toLowerCase().includes(".png")) {
          logoImage = await pdfDoc.embedPng(logoBytes)
        } else {
          logoImage = await pdfDoc.embedJpg(logoBytes)
        }
      }

      if (logoImage) {
        // Logo centrado verticalmente en la zona gris, ocupando todo el alto
        const maxLogoHeight = headerHeight - 20
        const logoScale = Math.min(maxLogoHeight / logoImage.height, 120 / logoImage.width)
        const logoDims = logoImage.scale(logoScale)

        page.drawImage(logoImage, {
          x: margin + 10,
          y: height - headerHeight + (headerHeight - logoDims.height) / 2,
          width: logoDims.width,
          height: logoDims.height,
        })

        logoWidth = logoDims.width + 30
      }
    } catch (error) {
      registrarErrorServidor("Error cargando logo:", error)
    }
  }

  // DATOS DE LA FACTURA DERECHA - En la zona gris
  const facturaDataX = width - margin - 200
  let facturaY = height - 30

  page.drawText("FACTURA", {
    x: facturaDataX,
    y: facturaY,
    size: 20,
    font: fontBold,
    color: darkGray,
  })
  facturaY -= 25

  page.drawText(`Nº ${factura.numero_factura}`, {
    x: facturaDataX,
    y: facturaY,
    size: 12,
    font: fontBold,
    color: darkGray,
  })
  facturaY -= 18

  page.drawText(`Fecha: ${formatDate(factura.fecha_emision)}`, {
    x: facturaDataX,
    y: facturaY,
    size: 9,
    font: fontRegular,
    color: darkGray,
  })
  facturaY -= 14

  page.drawText(`Vencimiento: ${formatDate(factura.fecha_vencimiento)}`, {
    x: facturaDataX,
    y: facturaY,
    size: 9,
    font: fontRegular,
    color: darkGray,
  })

  // ==========================================
  // ÁREA BLANCA: Datos empresa (izq) + Datos cliente (der)
  // ==========================================
  y = height - headerHeight - 30

  const columnWidth = (width - 2 * margin - 20) / 2

  // RECTÁNGULO IZQUIERDO: DATOS DE MI EMPRESA
  const rectEmpresaX = margin
  const rectEmpresaY = y - 110
  page.drawRectangle({
    x: rectEmpresaX,
    y: rectEmpresaY,
    width: columnWidth,
    height: 110,
    borderColor: lightGray,
    borderWidth: 1,
  })

  let empresaY = y - 10
  page.drawText("DATOS DE LA EMPRESA", {
    x: rectEmpresaX + 10,
    y: empresaY,
    size: 11,
    font: fontBold,
    color: darkGray,
  })
  empresaY -= 18

  if (config?.nombre_empresa) {
    page.drawText(config.nombre_empresa, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 10,
      font: fontBold,
    })
    empresaY -= 14
  }

  if (config?.cif) {
    page.drawText(`CIF: ${config.cif}`, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    empresaY -= 12
  }

  if (config?.direccion) {
    page.drawText(config.direccion, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    empresaY -= 12
  }

  if (config?.telefono) {
    page.drawText(`Tel: ${config.telefono}`, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    empresaY -= 12
  }

  if (config?.email) {
    page.drawText(`Email: ${config.email}`, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
  }

  // RECTÁNGULO DERECHO: DATOS DEL CLIENTE
  const rectClienteX = rectEmpresaX + columnWidth + 20
  const rectClienteY = y - 110
  page.drawRectangle({
    x: rectClienteX,
    y: rectClienteY,
    width: columnWidth,
    height: 110,
    borderColor: lightGray,
    borderWidth: 1,
  })

  let clienteY = y - 10
  page.drawText("DATOS DEL CLIENTE", {
    x: rectClienteX + 10,
    y: clienteY,
    size: 11,
    font: fontBold,
    color: darkGray,
  })
  clienteY -= 18

  if (factura.cliente?.nombre) {
    page.drawText(factura.cliente.nombre, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 10,
      font: fontBold,
      color: darkGray,
    })
    clienteY -= 14
  }

  if (factura.cliente?.empresa) {
    page.drawText(factura.cliente.empresa, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 12
  }

  if (factura.cliente?.cif) {
    page.drawText(`CIF: ${factura.cliente.cif}`, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 12
  }

  if (factura.cliente?.calle || factura.cliente?.ciudad || factura.cliente?.codigo_postal) {
    const direccion = [
      factura.cliente.calle,
      factura.cliente.codigo_postal,
      factura.cliente.ciudad,
    ]
      .filter(Boolean)
      .join(", ")

    page.drawText(direccion.length > 50 ? direccion.substring(0, 47) + "..." : direccion, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 12
  }

  if (factura.cliente?.telefono) {
    page.drawText(`Tel: ${factura.cliente.telefono}`, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
    clienteY -= 12
  }

  if (factura.cliente?.email) {
    page.drawText(`Email: ${factura.cliente.email}`, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: fontRegular,
      color: darkGray,
    })
  }

  // Posicionamos la tabla debajo de los rectángulos
  y = rectClienteY - 40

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

  page.drawText(`${etiquetaIva(Number((factura as any).tipo_iva ?? 21))}:`, {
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

  // Factura sin IVA: motivo legal (lo indica la ficha del cliente al emitirla)
  if (Number((factura as any).tipo_iva) === 0 && (factura as any).motivo_exencion) {
    page.drawText(String((factura as any).motivo_exencion).slice(0, 120), { x: margin, y, size: 8.5, font: fontRegular, color: darkGray })
    y -= 18
  }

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

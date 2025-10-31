import { NextRequest } from "next/server"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { PDFDocument, StandardFonts, rgb, PDFPage } from "pdf-lib"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"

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

  // Obtener items con JOIN a artículos para asegurar que tenemos el nombre
  const { data: items } = await supabase
    .from("items_pedido")
    .select(`
      articulo_codigo,
      articulo_nombre,
      cantidad,
      precio_unitario,
      subtotal,
      articulo_id,
      articulos (
        codigo,
        nombre
      )
    `)
    .eq("pedido_id", albaran.pedido_id)
  
  // Asegurar que cada item tiene el nombre del artículo
  const itemsConNombre = items?.map(item => ({
    ...item,
    articulo_codigo: item.articulo_codigo || item.articulos?.codigo || '-',
    articulo_nombre: item.articulo_nombre || item.articulos?.nombre || 'Sin nombre',
    cantidad: item.cantidad || 0,
    precio_unitario: item.precio_unitario || 0,
    subtotal: item.subtotal || 0
  })) || []
  
  console.log("[PDF] Items encontrados:", itemsConNombre.length)
  console.log("[PDF] Primer item:", itemsConNombre[0])

  // Obtener configuración de empresa
  const { data: configEmpresa } = await getConfiguracionEmpresa()

  // 2) Crear PDF con diseño profesional
  console.log("[PDF] Generando documento PDF profesional...")
  return await generateProfessionalPDF(albaran, cliente, itemsConNombre, configEmpresa)
}

// Función para generar PDF profesional
async function generateProfessionalPDF(albaran: any, cliente: any, items: any[], configEmpresa: any) {
  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595.28, 841.89]) // A4
  const { width, height } = page.getSize()
  const margin = 50

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  // Colores
  const primaryColor = rgb(0.85, 0.85, 0.85) // Gris claro
  const grayColor = rgb(0.5, 0.5, 0.5)
  const lightGray = rgb(0.9, 0.9, 0.9)
  const darkGray = rgb(0.3, 0.3, 0.3)

  let y = height - margin

  // HEADER - Empresa
  page.drawRectangle({
    x: 0,
    y: height - 120,
    width: width,
    height: 120,
    color: primaryColor,
  })

  // Logo de empresa (si existe) - Tamaño ajustado (100px)
  if (configEmpresa?.logo_url) {
    try {
      let logoImage
      if (configEmpresa.logo_url.startsWith('data:image/')) {
        // Es base64
        const base64Data = configEmpresa.logo_url.split(',')[1]
        const imageBytes = Buffer.from(base64Data, 'base64')
        
        if (configEmpresa.logo_url.includes('image/png')) {
          logoImage = await pdfDoc.embedPng(imageBytes)
        } else if (configEmpresa.logo_url.includes('image/jpeg') || configEmpresa.logo_url.includes('image/jpg')) {
          logoImage = await pdfDoc.embedJpg(imageBytes)
        }
      }

      if (logoImage) {
        // Logo ajustado para caber en el rectángulo (100px)
        const logoScale = 100 / Math.max(logoImage.width, logoImage.height)
        const logoDims = logoImage.scale(logoScale)
        
        // Posición dentro del header gris
        page.drawImage(logoImage, {
          x: 20,
          y: height - 30 - logoDims.height,
          width: logoDims.width,
          height: logoDims.height,
        })
        
        // Datos de empresa AL LADO del logo (a la derecha)
        let yDatos = height - 35
        let xDatos = 25 + logoDims.width + 15 // Logo + margen
        
        if (configEmpresa?.nombre_empresa) {
          page.drawText(configEmpresa.nombre_empresa, {
            x: xDatos,
            y: yDatos,
            size: 14,
            font: fontBold,
            color: darkGray,
          })
          yDatos -= 16
        }
        
        if (configEmpresa?.nif || configEmpresa?.telefono || configEmpresa?.email) {
          page.drawText([
            configEmpresa?.nif ? `NIF: ${configEmpresa.nif}` : '',
            configEmpresa?.telefono || '',
            configEmpresa?.email || ''
          ].filter(Boolean).join(' • '), {
            x: xDatos,
            y: yDatos,
            size: 9,
            font: font,
            color: grayColor,
          })
          yDatos -= 12
        }
        
        if (configEmpresa?.direccion) {
          page.drawText(configEmpresa.direccion, {
            x: xDatos,
            y: yDatos,
            size: 9,
            font: font,
            color: grayColor,
          })
        }
      }
    } catch (error) {
      console.error("[PDF] Error al cargar logo:", error)
    }
  }

  // DOCUMENTO INFO (derecha)
  const docX = width - margin - 150
  page.drawText("ALBARÁN", {
    x: docX,
    y: height - 50,
    size: 20,
    font: fontBold,
    color: darkGray, // Texto oscuro
  })

  page.drawText(`Nº ${albaran.numero_albaran || '-'}`, {
    x: docX,
    y: height - 72,
    size: 11,
    font: fontBold,
    color: darkGray, // Texto oscuro
  })

  page.drawText(`Tipo: ${albaran.tipo === 'entrega' ? 'Entrega' : 'Recogida'}`, {
    x: docX,
    y: height - 90,
    size: 9,
    font: font,
    color: grayColor,
  })

  y = height - 150

  // FECHA
  const fecha = albaran.fecha_emision ? new Date(albaran.fecha_emision).toLocaleDateString('es-ES') : new Date().toLocaleDateString('es-ES')
  page.drawText(`Fecha: ${fecha}`, {
    x: margin,
    y,
    size: 10,
    font: font,
    color: grayColor,
  })

  y -= 35

  // CLIENTE
  page.drawRectangle({
    x: margin,
    y: y - 75,
    width: (width - margin * 2) / 2 - 10,
    height: 90,
    borderColor: lightGray,
    borderWidth: 1,
  })

  page.drawText("CLIENTE", {
    x: margin + 10,
    y: y,
    size: 11,
    font: fontBold,
    color: darkGray, // Cambiado de primaryColor a darkGray
  })

  y -= 18
  if (cliente?.nombre || cliente?.apellidos) {
    page.drawText(`${cliente.nombre || ''} ${cliente.apellidos || ''}`.trim(), {
      x: margin + 10,
      y,
      size: 10,
      font: fontBold,
    })
    y -= 14
  }

  if (cliente?.empresa) {
    page.drawText(cliente.empresa, {
      x: margin + 10,
      y,
      size: 9,
      font: font,
    })
    y -= 12
  }

  if (cliente?.nif) {
    page.drawText(`NIF: ${cliente.nif}`, {
      x: margin + 10,
      y,
      size: 9,
      font: font,
      color: grayColor,
    })
    y -= 12
  }

  if (cliente?.telefono || cliente?.email) {
    page.drawText([cliente.telefono, cliente.email].filter(Boolean).join(' • '), {
      x: margin + 10,
      y,
      size: 8,
      font: font,
      color: grayColor,
    })
  }

  // DIRECCIÓN ENTREGA
  const midX = width / 2 + 5
  let yDir = height - 185

  page.drawRectangle({
    x: midX,
    y: yDir - 75,
    width: (width - margin * 2) / 2 - 10,
    height: 90,
    borderColor: lightGray,
    borderWidth: 1,
  })

  page.drawText("DIRECCIÓN DE ENTREGA", {
    x: midX + 10,
    y: yDir,
    size: 11,
    font: fontBold,
    color: darkGray, // Cambiado de primaryColor a darkGray
  })

  yDir -= 18
  const direccion = albaran.direccion_entrega || `${cliente?.calle || ''} ${cliente?.codigo_postal || ''} ${cliente?.ciudad || ''}`.trim()
  
  if (direccion) {
    const dirLines = wrapText(direccion, 45)
    for (const line of dirLines.slice(0, 3)) {
      page.drawText(line, {
        x: midX + 10,
        y: yDir,
        size: 9,
        font: font,
      })
      yDir -= 12
    }
  }

  y = height - 300

  // TABLA DE ARTÍCULOS
  page.drawRectangle({
    x: margin,
    y: y - 25,
    width: width - margin * 2,
    height: 25,
    color: lightGray,
  })

  // Headers tabla
  page.drawText("CÓD.", {
    x: margin + 5,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  page.drawText("DESCRIPCIÓN", {
    x: margin + 80,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  page.drawText("CANT.", {
    x: width - margin - 170,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  page.drawText("PRECIO", {
    x: width - margin - 120,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  page.drawText("TOTAL", {
    x: width - margin - 60,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  y -= 35

  // Items
  let subtotal = 0
  for (const item of items) {
    const itemTotal = (item.cantidad || 0) * (item.precio_unitario || 0)
    subtotal += itemTotal

    // Código
    page.drawText((item.articulo_codigo || '-').substring(0, 12), {
      x: margin + 5,
      y,
      size: 8,
      font: font,
    })

    // Nombre
    const nombreLines = wrapText(item.articulo_nombre || 'Sin nombre', 35)
    page.drawText(nombreLines[0], {
      x: margin + 80,
      y,
      size: 8,
      font: font,
    })

    // Cantidad
    page.drawText(String(item.cantidad || 0), {
      x: width - margin - 165,
      y,
      size: 8,
      font: font,
    })

    // Precio unitario
    page.drawText(`${(item.precio_unitario || 0).toFixed(2)} €`, {
      x: width - margin - 130,
      y,
      size: 8,
      font: font,
    })

    // Total
    page.drawText(`${itemTotal.toFixed(2)} €`, {
      x: width - margin - 70,
      y,
      size: 8,
      font: fontBold,
    })

    y -= 18

    if (y < 200) break // Prevenir overflow
  }

  // Línea separadora
  page.drawLine({
    start: { x: margin, y: y + 5 },
    end: { x: width - margin, y: y + 5 },
    thickness: 1,
    color: lightGray,
  })

  y -= 20

  // TOTALES
  const iva = subtotal * 0.21
  const total = subtotal + iva

  page.drawText("Subtotal:", {
    x: width - margin - 170,
    y,
    size: 10,
    font: font,
  })

  page.drawText(`${subtotal.toFixed(2)} €`, {
    x: width - margin - 70,
    y,
    size: 10,
    font: fontBold,
  })

  y -= 15

  page.drawText("IVA (21%):", {
    x: width - margin - 170,
    y,
    size: 10,
    font: font,
  })

  page.drawText(`${iva.toFixed(2)} €`, {
    x: width - margin - 70,
    y,
    size: 10,
    font: fontBold,
  })

  y -= 20

  // Subir el total 1.5 veces más (eliminamos el desplazamiento extra)

  page.drawRectangle({
    x: width - margin - 180,
    y: y - 5,
    width: 180,
    height: 25,
    color: darkGray, // Cambiado de primaryColor (azul) a darkGray
  })

  page.drawText("TOTAL:", {
    x: width - margin - 165,
    y: y + 5,
    size: 12,
    font: fontBold,
    color: rgb(1, 1, 1), // Texto blanco sobre fondo gris oscuro
  })

  page.drawText(`${total.toFixed(2)} €`, {
    x: width - margin - 70,
    y: y + 5,
    size: 12,
    font: fontBold,
    color: rgb(1, 1, 1), // Texto blanco sobre fondo gris oscuro
  })

  y -= 35 // Más espacio después del total

  // OBSERVACIONES
  if (albaran.observaciones) {
    y -= 40
    page.drawText("Observaciones:", {
      x: margin,
      y,
      size: 9,
      font: fontBold,
      color: grayColor,
    })
    y -= 12
    const obsLines = wrapText(albaran.observaciones, 90)
    for (const line of obsLines.slice(0, 3)) {
      page.drawText(line, {
        x: margin,
        y,
        size: 8,
        font: font,
      })
      y -= 10
    }
  }

  // FIRMA
  y -= 30
  if (y > 100) {
    page.drawText("Firma del cliente:", {
      x: margin,
      y,
      size: 10,
      font: fontBold,
    })

    // Recuadro de la firma
    page.drawRectangle({
      x: margin,
      y: y - 95,
      width: 200,
      height: 85,
      borderColor: lightGray,
      borderWidth: 1,
    })

    try {
      if (albaran.firma_cliente) {
        const parsed = JSON.parse(albaran.firma_cliente)
        
        // Dibujar la firma
        if (parsed?.firma?.startsWith("data:image/")) {
          const bin = Buffer.from(parsed.firma.split(",")[1], "base64")
          let img
          if (parsed.firma.includes("image/png")) img = await pdfDoc.embedPng(bin)
          else img = await pdfDoc.embedJpg(bin)
          const dims = img.scale(0.25)
          page.drawImage(img, { x: margin + 10, y: y - 65, width: dims.width, height: dims.height })
        }
        
        // Datos del firmante debajo de la firma
        let yFirmante = y - 78
        
        if (parsed?.nombre) {
          page.drawText(`Nombre: ${parsed.nombre}`, {
            x: margin + 10,
            y: yFirmante,
            size: 8,
            font: font,
            color: grayColor,
          })
          yFirmante -= 10
        }
        
        if (parsed?.dni) {
          page.drawText(`DNI: ${parsed.dni}`, {
            x: margin + 10,
            y: yFirmante,
            size: 8,
            font: font,
            color: grayColor,
          })
        }
      }
    } catch (e) {
      console.error("[PDF] Error al cargar firma:", e)
    }
    
    y -= 100
  }

  // Footer
  page.drawText(`Generado el ${new Date().toLocaleString('es-ES')}`, {
    x: margin,
    y: 30,
    size: 7,
    font: font,
    color: grayColor,
  })

  const pdfBytes = await pdfDoc.save()
  console.log("[PDF] PDF profesional generado, tamaño:", pdfBytes.length, "bytes")

  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="albaran-${albaran.numero_albaran || albaran.id}.pdf"`,
  })
  
  return new Response(pdfBytes, { status: 200, headers })
}

// Función helper para wrap de texto
function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let currentLine = ''

  for (const word of words) {
    if ((currentLine + ' ' + word).length <= maxChars) {
      currentLine = currentLine ? currentLine + ' ' + word : word
    } else {
      if (currentLine) lines.push(currentLine)
      currentLine = word
    }
  }
  if (currentLine) lines.push(currentLine)
  return lines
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
    "Content-Disposition": `inline; filename="albaran-demo-${albaranId}.pdf"`,
  })
  
  return new Response(pdfBytes, { status: 200, headers })
}

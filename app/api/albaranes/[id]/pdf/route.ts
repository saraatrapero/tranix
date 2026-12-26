import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextRequest } from "next/server"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { PDFDocument, StandardFonts, rgb, PDFPage } from "pdf-lib"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  logger.log("[PDF] ===== INICIO: Generando PDF de albarán =====")
  logger.log("[PDF] Request URL:", _req.url)
  logger.log("[PDF] Request method:", _req.method)
  
  const { id: albaranId } = await params
  logger.log("[PDF] Albarán ID recibido:", albaranId)

  // Verificar si Supabase está configurado
  if (!shouldUseSupabase()) {
    logger.log("[PDF] Modo demo - generando PDF de prueba")
    return generateDemoPDF(albaranId)
  }

  let supabase
  try {
    supabase = createAdminClient()
  } catch (error) {
    registrarErrorServidor("[PDF] Error al crear cliente Supabase:", error)
    logger.log("[PDF] Fallback a modo demo")
    return generateDemoPDF(albaranId)
  }
  if (!supabase) {
    return new Response("Error de configuración", { status: 500 })
  }

  // 1) Cargar detalle
  const { data: albaran, error: albError } = await supabase
    .from("albaranes")
    .select("*, pedido:pedidos (*)")
    .eq("id", albaranId)
    .single()

  if (albError || !albaran) {
    registrarErrorServidor("[PDF] Error al obtener albarán:", albError)
    return new Response("Albarán no encontrado", { status: 404 })
  }
  
  logger.log("[PDF] Albarán encontrado:", {
    numero: albaran.numero_albaran,
    pedido_id: albaran.pedido_id,
    tipo: albaran.tipo
  })

  let cliente: any = null
  if (albaran?.pedido?.cliente_id) {
    const { data: c } = await supabase
      .from("clientes")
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
    articulo_codigo: item.articulo_codigo || (item.articulos as any)?.codigo || '-',
    articulo_nombre: item.articulo_nombre || (item.articulos as any)?.nombre || 'Sin nombre',
    cantidad: item.cantidad || 0,
    precio_unitario: item.precio_unitario || 0,
    subtotal: item.subtotal || 0
  })) || []
  
  logger.log("[PDF] Items encontrados:", itemsConNombre.length)
  logger.log("[PDF] Primer item:", itemsConNombre[0])

  // Obtener configuración de empresa
  const { data: configEmpresa } = await getConfiguracionEmpresa()

  // 2) Crear PDF con diseño profesional
  logger.log("[PDF] Generando documento PDF profesional...")

  // Por seguridad, limpiamos los campos económicos de los items antes de
  // pasarlos al generador de PDF de albarán para garantizar que nunca
  // aparezcan "precio", "subtotal" o totales en un albarán.
  const itemsSinPrecio = itemsConNombre.map(i => ({
    articulo_codigo: i.articulo_codigo,
    articulo_nombre: i.articulo_nombre,
    cantidad: i.cantidad,
    articulo_id: i.articulo_id,
  }))

  return await generateProfessionalPDF(albaran, cliente, itemsSinPrecio, configEmpresa)
}

// Función para generar PDF profesional
async function generateProfessionalPDF(albaran: any, cliente: any, items: any[], configEmpresa: any) {
  try {
    logger.log("[PDF] Iniciando generación de PDF profesional")
    logger.log("[PDF] Albarán:", { numero: albaran.numero_albaran, tipo: albaran.tipo })
    logger.log("[PDF] Cliente:", cliente?.nombre || 'Sin cliente')
    logger.log("[PDF] Items:", items?.length || 0)
    logger.log("[PDF] Config empresa:", configEmpresa?.nombre_empresa || 'Sin config')
    
    const pdfDoc = await PDFDocument.create()
    const page = pdfDoc.addPage([595.28, 841.89]) // A4
    const { width, height } = page.getSize()
    const margin = 50

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  // Colores
  const grayHeader = rgb(0.95, 0.95, 0.95)
  const grayColor = rgb(0.5, 0.5, 0.5)
  const lightGray = rgb(0.9, 0.9, 0.9)
  const darkGray = rgb(0.3, 0.3, 0.3)
  const black = rgb(0, 0, 0)

  let y = height - margin

  // ==========================================
  // CABECERA GRIS: Logo (izquierda) + Datos del albarán (derecha)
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
  if (configEmpresa?.logo_url) {
    try {
      let logoImage
      if (configEmpresa.logo_url.startsWith('data:image/')) {
        const base64Data = configEmpresa.logo_url.split(',')[1]
        const imageBytes = Buffer.from(base64Data, 'base64')
        
        if (configEmpresa.logo_url.includes('image/png')) {
          logoImage = await pdfDoc.embedPng(imageBytes)
        } else if (configEmpresa.logo_url.includes('image/jpeg') || configEmpresa.logo_url.includes('image/jpg')) {
          logoImage = await pdfDoc.embedJpg(imageBytes)
        }
      }

      if (logoImage) {
        // Logo más grande, centrado verticalmente en la zona gris
        const maxLogoHeight = headerHeight - 20 // Margen vertical
        const logoScale = Math.min(maxLogoHeight / logoImage.height, 180 / logoImage.width)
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
      registrarErrorServidor("[PDF] Error al cargar logo:", error)
    }
  }

  // DATOS DEL ALBARÁN DERECHA - Más a la derecha respetando margen
  const dataX = width - margin - 170
  let dataY = height - 30
  
  page.drawText("ALBARÁN", {
    x: dataX,
    y: dataY,
    size: 20,
    font: fontBold,
    color: darkGray,
  })
  dataY -= 25

  page.drawText(`Nº ${albaran.numero_albaran || '-'}`, {
    x: dataX,
    y: dataY,
    size: 12,
    font: fontBold,
    color: darkGray,
  })
  dataY -= 18

  // Tipo de albarán sin emojis (Helvetica no los soporta)
  const tipoTexto = albaran.tipo === 'entrega' ? 'ENTREGA' : albaran.tipo === 'limpieza' ? 'LIMPIEZA' : 'RECOGIDA'
  const tipoColor = albaran.tipo === 'entrega' ? rgb(0.13, 0.55, 0.13) : albaran.tipo === 'limpieza' ? rgb(0.55, 0.27, 0.68) : rgb(0.85, 0.55, 0.1)
  
  page.drawText(`Tipo: ${tipoTexto}`, {
    x: dataX,
    y: dataY,
    size: 10,
    font: fontBold,
    color: tipoColor,
  })
  dataY -= 16

  const fecha = albaran.fecha_emision ? new Date(albaran.fecha_emision).toLocaleDateString('es-ES') : new Date().toLocaleDateString('es-ES')
  page.drawText(`Fecha: ${fecha}`, {
    x: dataX,
    y: dataY,
    size: 9,
    font: font,
    color: grayColor,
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

  if (configEmpresa?.nombre_empresa) {
    page.drawText(configEmpresa.nombre_empresa, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 10,
      font: fontBold,
    })
    empresaY -= 14
  }

  if (configEmpresa?.nif) {
    page.drawText(`NIF: ${configEmpresa.nif}`, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: font,
      color: grayColor,
    })
    empresaY -= 12
  }

  if (configEmpresa?.direccion) {
    page.drawText(configEmpresa.direccion, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: font,
      color: grayColor,
    })
    empresaY -= 12
  }

  if (configEmpresa?.telefono) {
    page.drawText(`Tel: ${configEmpresa.telefono}`, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: font,
      color: grayColor,
    })
    empresaY -= 12
  }

  if (configEmpresa?.email) {
    page.drawText(`Email: ${configEmpresa.email}`, {
      x: rectEmpresaX + 10,
      y: empresaY,
      size: 9,
      font: font,
      color: grayColor,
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

  if (cliente?.nombre || cliente?.apellidos) {
    page.drawText(`${cliente.nombre || ''} ${cliente.apellidos || ''}`.trim(), {
      x: rectClienteX + 10,
      y: clienteY,
      size: 10,
      font: fontBold,
    })
    clienteY -= 14
  }

  if (cliente?.empresa) {
    page.drawText(cliente.empresa, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: font,
    })
    clienteY -= 12
  }

  if (cliente?.nif) {
    page.drawText(`NIF: ${cliente.nif}`, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: font,
      color: grayColor,
    })
    clienteY -= 12
  }

  if (cliente?.calle || cliente?.ciudad || cliente?.codigo_postal) {
    const direccionCliente = [cliente?.calle, `${cliente?.codigo_postal || ''} ${cliente?.ciudad || ''}`.trim()]
      .filter(Boolean)
      .join(', ')
    page.drawText(direccionCliente, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: font,
      color: grayColor,
    })
    clienteY -= 12
  }

  if (cliente?.telefono) {
    page.drawText(`Tel: ${cliente.telefono}`, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: font,
      color: grayColor,
    })
    clienteY -= 12
  }

  if (cliente?.email) {
    page.drawText(`Email: ${cliente.email}`, {
      x: rectClienteX + 10,
      y: clienteY,
      size: 9,
      font: font,
      color: grayColor,
    })
  }

  // ==========================================
  // TABLA DE ARTÍCULOS
  // ==========================================
  y = rectClienteY - 40

  // DIRECCIÓN ENTREGA (si existe)
  if (albaran.direccion_entrega) {
    page.drawText("Dirección de entrega/recogida:", {
      x: margin,
      y,
      size: 9,
      font: fontBold,
      color: grayColor,
    })
    y -= 12
    page.drawText(albaran.direccion_entrega, {
      x: margin,
      y,
      size: 9,
      font: font,
      color: grayColor,
    })
    y -= 25
  } else {
    y -= 10
  }

  // TABLA DE ARTÍCULOS (sin precios - solo para control de entrega)
  page.drawRectangle({
    x: margin,
    y: y - 25,
    width: width - margin * 2,
    height: 25,
    color: lightGray,
  })

  // Headers tabla (sin precios)
  page.drawText("CÓD.", {
    x: margin + 5,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  page.drawText("DESCRIPCIÓN", {
    x: margin + 100,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  page.drawText("CANT.", {
    x: width - margin - 60,
    y: y - 17,
    size: 9,
    font: fontBold,
  })

  y -= 35

  // Items (sin precios)
  for (const item of items) {
    // Código
    page.drawText((item.articulo_codigo || '-').substring(0, 15), {
      x: margin + 5,
      y,
      size: 8,
      font: font,
    })

    // Nombre (más espacio al no tener columnas de precio)
    const nombreLines = wrapText(item.articulo_nombre || 'Sin nombre', 50)
    page.drawText(nombreLines[0], {
      x: margin + 100,
      y,
      size: 8,
      font: font,
    })

    // Cantidad (centrada en su columna)
    page.drawText(String(item.cantidad || 0), {
      x: width - margin - 50,
      y,
      size: 8,
      font: font,
    })

    y -= 18

    if (y < 200) break // Prevenir overflow
  }

  // Línea separadora final
  page.drawLine({
    start: { x: margin, y: y + 5 },
    end: { x: width - margin, y: y + 5 },
    thickness: 1,
    color: lightGray,
  })

  y -= 20

  // Nota: Los precios aparecerán en la factura
  page.drawText("Los precios y totales se detallan en la factura correspondiente.", {
    x: margin,
    y,
    size: 8,
    font: font,
    color: rgb(0.5, 0.5, 0.5),
  })

  y -= 40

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

  // FIRMA Y FOTO
  y -= 30
  if (y > 150) {
    page.drawText("Firma del cliente:", {
      x: margin,
      y,
      size: 10,
      font: fontBold,
    })

    // Recuadro de la firma
    page.drawRectangle({
      x: margin,
      y: y - 120,
      width: 200,
      height: 110,
      borderColor: lightGray,
      borderWidth: 1,
    })

    // Recuadro de la foto (al lado de la firma)
    page.drawRectangle({
      x: margin + 220,
      y: y - 120,
      width: 150,
      height: 110,
      borderColor: lightGray,
      borderWidth: 1,
    })
    
    page.drawText("Foto del servicio:", {
      x: margin + 220,
      y,
      size: 10,
      font: fontBold,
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
          
          // Calcular escala para que quepa en el recuadro
          const maxWidth = 180
          const maxHeight = 60
          const scale = Math.min(maxWidth / img.width, maxHeight / img.height, 0.5)
          const dims = img.scale(scale)
          
          page.drawImage(img, { 
            x: margin + 10, 
            y: y - 75, 
            width: dims.width, 
            height: dims.height 
          })
        }
        
        // Dibujar la foto si existe (puede ser URL o base64)
        let fotoData = parsed?.foto || (parsed?.fotos && parsed.fotos[0])
        
        // Si no hay foto en firma_cliente, intentar cargar desde foto_entrega
        if (!fotoData && albaran.foto_entrega) {
          fotoData = albaran.foto_entrega
        }
        
        if (fotoData) {
          try {
            let fotoBin: Buffer
            
            if (fotoData.startsWith("data:image/")) {
              // Es base64
              fotoBin = Buffer.from(fotoData.split(",")[1], "base64")
            } else if (fotoData.startsWith("http")) {
              // Es URL, descargar la imagen
              const response = await fetch(fotoData)
              const arrayBuffer = await response.arrayBuffer()
              fotoBin = Buffer.from(arrayBuffer)
            } else {
              throw new Error("Formato de foto no reconocido")
            }
            
            let fotoImg
            if (fotoData.includes("image/png") || fotoData.includes(".png")) {
              fotoImg = await pdfDoc.embedPng(fotoBin)
            } else {
              fotoImg = await pdfDoc.embedJpg(fotoBin)
            }
            
            // Calcular escala para la foto
            const maxFotoWidth = 130
            const maxFotoHeight = 80
            const fotoScale = Math.min(maxFotoWidth / fotoImg.width, maxFotoHeight / fotoImg.height)
            const fotoDims = fotoImg.scale(fotoScale)
            
            page.drawImage(fotoImg, { 
              x: margin + 230, 
              y: y - 100, 
              width: fotoDims.width, 
              height: fotoDims.height 
            })
            
            // Mostrar fecha de la foto si existe
            if (albaran.foto_fecha) {
              const fechaFoto = new Date(albaran.foto_fecha).toLocaleString('es-ES')
              page.drawText(`Foto: ${fechaFoto}`, {
                x: margin + 230,
                y: y - 115,
                size: 6,
                font: font,
                color: grayColor,
              })
            }
          } catch (fotoError) {
            registrarErrorServidor("[PDF] Error al cargar foto:", fotoError)
            page.drawText("Foto no disponible", {
              x: margin + 240,
              y: y - 60,
              size: 8,
              font: font,
              color: grayColor,
            })
          }
        } else {
          page.drawText("Sin foto", {
            x: margin + 270,
            y: y - 60,
            size: 8,
            font: font,
            color: grayColor,
          })
        }
        
        // Datos del firmante debajo de la firma
        let yFirmante = y - 85
        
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
          yFirmante -= 10
        }
        
        // Fecha y hora de la firma
        if (parsed?.fechaHora) {
          page.drawText(`Fecha/Hora: ${parsed.fechaHora}`, {
            x: margin + 10,
            y: yFirmante,
            size: 7,
            font: font,
            color: grayColor,
          })
        } else if (parsed?.timestamp) {
          const fechaFirma = new Date(parsed.timestamp).toLocaleString('es-ES')
          page.drawText(`Fecha/Hora: ${fechaFirma}`, {
            x: margin + 10,
            y: yFirmante,
            size: 7,
            font: font,
            color: grayColor,
          })
        }
      } else {
        page.drawText("Pendiente de firma", {
          x: margin + 50,
          y: y - 60,
          size: 9,
          font: font,
          color: grayColor,
        })
        page.drawText("Sin foto", {
          x: margin + 270,
          y: y - 60,
          size: 8,
          font: font,
          color: grayColor,
        })
      }
    } catch (e) {
      registrarErrorServidor("[PDF] Error al cargar firma:", e)
      page.drawText("Error al cargar firma", {
        x: margin + 10,
        y: y - 60,
        size: 8,
        font: font,
        color: rgb(0.8, 0.2, 0.2),
      })
    }
    
    y -= 125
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
  logger.log("[PDF] PDF profesional generado, tamaño:", pdfBytes.length, "bytes")

  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="albaran-${albaran.numero_albaran || albaran.id}.pdf"`,
  })
  
  return new Response(pdfBytes, { status: 200, headers })
  } catch (error) {
    registrarErrorServidor("[PDF] Error generando PDF:", error)
    return new Response(`Error generando PDF: ${error}`, { status: 500 })
  }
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
  logger.log("[PDF] Generando PDF de demostración para albarán:", albaranId)
  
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
  drawText("- Mesa plegable x2", margin, y)
  y -= 14
  drawText("- Silla apilable x8", margin, y)
  y -= 14
  drawText("- Carpa 3x3m x1", margin, y)
  y -= 20
  drawText("Los precios se detallan en la factura.", margin, y, { size: 9 })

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
  logger.log("[PDF] PDF de demostración generado, tamaño:", pdfBytes.length, "bytes")
  
  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="albaran-demo-${albaranId}.pdf"`,
  })
  
  return new Response(pdfBytes, { status: 200, headers })
}

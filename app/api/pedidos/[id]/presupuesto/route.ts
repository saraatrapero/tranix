import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextRequest } from "next/server"
import { cuotaIva, etiquetaIva, normalizarTipoIva } from "@/lib/iva"
import { urlPublica } from "@/lib/url-publica"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { dibujarPresupuestoFirmado } from "@/lib/presupuesto-firma-pdf"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import QRCode from "qrcode"
import { agruparPorFamilia } from "@/lib/familias"
import { diasAlquiler, importeExtra, importeLinea, periodo, redondear } from "@/lib/importes"

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  logger.log("[PDF Presupuesto] ===== INICIO: Generando presupuesto =====")
  
  const { id: pedidoId } = await params
  logger.log("[PDF Presupuesto] Pedido ID:", pedidoId)

  if (!shouldUseSupabase()) {
    return new Response("Modo demo no disponible para presupuestos", { status: 503 })
  }

  let supabase
  try {
    supabase = createAdminClient()
  } catch (error) {
    registrarErrorServidor("[PDF Presupuesto] Error al crear cliente Supabase:", error)
    return new Response("Error de configuración", { status: 500 })
  }
  if (!supabase) {
    return new Response("Error de configuración", { status: 500 })
  }

  // Obtener el pedido
  const { data: pedido, error: pedidoError } = await supabase
    .from("pedidos")
    .select("*")
    .eq("id", pedidoId)
    .single()

  if (pedidoError || !pedido) {
    registrarErrorServidor("[PDF Presupuesto] Error al obtener pedido:", pedidoError)
    return new Response("Pedido no encontrado", { status: 404 })
  }

  // Presupuesto ya firmado: solo los administradores pueden verlo (PDF firmado, sin poder editarse)
  if (pedido.firma_cliente || pedido.fecha_firma) {
    const usuario = await getUsuarioActual()
    if (!usuario?.roles?.includes("admin")) {
      return new Response("Este presupuesto ya está firmado. Solo los administradores pueden verlo.", { status: 403 })
    }
  }

  // Obtener cliente
  let cliente: any = null
  if (pedido.cliente_id) {
    const { data: c } = await supabase
      .from("clientes")
      .select("*")
      .eq("id", pedido.cliente_id)
      .single()
    cliente = c
  }

  // Pedidos sin ficha de cliente: usar los datos de cliente guardados en el propio pedido
  if (!cliente && (pedido.cliente_nombre || pedido.cliente_empresa || pedido.cliente_email)) {
    cliente = {
      nombre: pedido.cliente_nombre || "",
      apellidos: "",
      empresa: pedido.cliente_empresa || "",
      nif: pedido.cliente_nif || "",
      email: pedido.cliente_email || "",
      telefono: pedido.cliente_telefono || "",
    }
  }

  // Obtener items del pedido
  const { data: items } = await supabase
    .from("items_pedido")
    .select(`
      *,
      articulos (
        codigo,
        nombre,
        categoria
      )
    `)
    .eq("pedido_id", pedidoId)

  // Obtener extras del pedido
  const { data: extras } = await supabase
    .from("extras_pedido")
    .select("*")
    .eq("pedido_id", pedidoId)

  // Obtener configuración de la empresa
  const configResult = await getConfiguracionEmpresa()
  const config = configResult.success ? configResult.data : null

  // Generar PDF
  const pdfBytes = await generarPDFPresupuesto({
    pedido,
    baseUrl: urlPublica(req),
    cliente,
    items: items || [],
    extras: extras || [],
    config
  })

  return new Response(pdfBytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="presupuesto-${pedido.firma_cliente ? "firmado-" : ""}${pedido.numero_pedido || pedidoId}.pdf"`
    }
  })
}

async function generarPDFPresupuesto(data: {
  pedido: any
  baseUrl: string
  cliente: any
  items: any[]
  extras: any[]
  config: any
}) {
  const { pedido, cliente, items, extras, config } = data

  const pdfDoc = await PDFDocument.create()
  let page = pdfDoc.addPage([595, 842]) // A4
  const { width, height } = page.getSize()
  
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  let yPos = height - 50

  // ============ CABECERA CON LOGO Y INFO PRESUPUESTO ============
  
  // Logo (si existe)
  if (config?.logo_url) {
    try {
      const logoResponse = await fetch(config.logo_url)
      const logoBytes = await logoResponse.arrayBuffer()
      const logoImage = await pdfDoc.embedPng(logoBytes)
      const logoDims = logoImage.scale(0.25)
      page.drawImage(logoImage, {
        x: 50,
        y: yPos - 80,
        width: logoDims.width,
        height: logoDims.height,
      })
    } catch (error) {
      registrarErrorServidor("[PDF] Error cargando logo:", error)
    }
  }

  // Info del presupuesto en la parte superior derecha (más a la derecha)
  const infoX = width - 180
  page.drawText("PRESUPUESTO Nº", {
    x: infoX,
    y: yPos,
    size: 11,
    font: fontBold,
    color: rgb(0.1, 0.3, 0.6)
  })
  yPos -= 15

  page.drawText(pedido.numero_pedido || pedido.id.substring(0, 8), {
    x: infoX,
    y: yPos,
    size: 14,
    font: fontBold,
    color: rgb(0.1, 0.3, 0.6)
  })
  yPos -= 18

  page.drawText(`Fecha: ${new Date(pedido.created_at).toLocaleDateString('es-ES')}`, {
    x: infoX,
    y: yPos,
    size: 9,
    font,
    color: rgb(0.3, 0.3, 0.3)
  })
  yPos -= 12

  if (pedido.fecha_inicio && pedido.fecha_fin) {
    page.drawText(`Periodo:`, {
      x: infoX,
      y: yPos,
      size: 9,
      font: fontBold,
      color: rgb(0.3, 0.3, 0.3)
    })
    yPos -= 12

    page.drawText(`${new Date(pedido.fecha_inicio).toLocaleDateString('es-ES')}`, {
      x: infoX,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
    yPos -= 12

    page.drawText(`${new Date(pedido.fecha_fin).toLocaleDateString('es-ES')}`, {
      x: infoX,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
    yPos -= 12

    const dias = diasAlquiler(pedido.fecha_inicio, pedido.fecha_fin)
    page.drawText(`Duración: ${dias} ${dias === 1 ? 'día' : 'días'}`, {
      x: infoX,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
  }

  yPos = height - 140

  // ============ TÍTULO PRESUPUESTO ============
  page.drawText("PRESUPUESTO", {
    x: 50,
    y: yPos,
    size: 20,
    font: fontBold,
    color: rgb(0.1, 0.3, 0.6)
  })
  yPos -= 10

  page.drawRectangle({
    x: 50,
    y: yPos - 5,
    width: width - 100,
    height: 2,
    color: rgb(0.1, 0.3, 0.6)
  })
  yPos -= 30

  // ============ DATOS DE LA EMPRESA Y CLIENTE ============
  
  // Columna izquierda - Datos de la empresa
  page.drawText("DATOS DE LA EMPRESA:", {
    x: 50,
    y: yPos,
    size: 11,
    font: fontBold
  })
  yPos -= 18

  page.drawText(config?.nombre_empresa || "EMPRESA", {
    x: 50,
    y: yPos,
    size: 10,
    font: fontBold,
    color: rgb(0.2, 0.2, 0.2)
  })
  yPos -= 15

  if (config?.nif) {
    page.drawText(`NIF: ${config.nif}`, {
      x: 50,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
    yPos -= 12
  }

  if (config?.direccion) {
    page.drawText(config.direccion, {
      x: 50,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
    yPos -= 12
  }

  if (config?.telefono) {
    page.drawText(`Tel: ${config.telefono}`, {
      x: 50,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
    yPos -= 12
  }

  if (config?.email) {
    page.drawText(`Email: ${config.email}`, {
      x: 50,
      y: yPos,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3)
    })
  }

  // Columna derecha - Datos del cliente
  const clienteX = width / 2 + 20
  let clienteY = height - 170

  page.drawText("DATOS DEL CLIENTE:", {
    x: clienteX,
    y: clienteY,
    size: 11,
    font: fontBold
  })
  clienteY -= 18

  if (cliente) {
    const nombreCompleto = `${cliente.nombre || ''} ${cliente.apellidos || ''}`.trim() || cliente.empresa || 'Cliente'
    page.drawText(nombreCompleto, {
      x: clienteX,
      y: clienteY,
      size: 10,
      font: fontBold
    })
    clienteY -= 15

    if (cliente.empresa && (cliente.nombre || cliente.apellidos)) {
      page.drawText(cliente.empresa, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font
      })
      clienteY -= 12
    }

    if (cliente.nif) {
      page.drawText(`NIF: ${cliente.nif}`, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font
      })
      clienteY -= 12
    }

    if (cliente.calle) {
      page.drawText(cliente.calle, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font
      })
      clienteY -= 12
    }

    if (cliente.ciudad || cliente.codigo_postal) {
      const ubicacion = [cliente.codigo_postal, cliente.ciudad].filter(Boolean).join(' ')
      page.drawText(ubicacion, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font
      })
      clienteY -= 12
    }

    if (cliente.telefono) {
      page.drawText(`Tel: ${cliente.telefono}`, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font
      })
      clienteY -= 12
    }

    if (cliente.email) {
      page.drawText(`Email: ${cliente.email}`, {
        x: clienteX,
        y: clienteY,
        size: 9,
        font
      })
    }
  }

  yPos = Math.min(yPos - 20, clienteY - 20)

  // ============ TABLA DE ARTÍCULOS ============
  
  page.drawText("DETALLE DEL PRESUPUESTO", {
    x: 50,
    y: yPos,
    size: 12,
    font: fontBold
  })
  yPos -= 20

  // Cabecera de tabla
  const tableTop = yPos
  const colCodigo = 50
  const colDescripcion = 120
  const colCantidad = 340
  const colPrecio = 390
  const colDias = 460
  const colTotal = 500

  page.drawRectangle({
    x: 45,
    y: yPos - 18,
    width: width - 90,
    height: 20,
    color: rgb(0.9, 0.9, 0.9)
  })

  page.drawText("Código", { x: colCodigo, y: yPos - 12, size: 9, font: fontBold })
  page.drawText("Descripción", { x: colDescripcion, y: yPos - 12, size: 9, font: fontBold })
  page.drawText("Cant.", { x: colCantidad, y: yPos - 12, size: 9, font: fontBold })
  page.drawText("Precio", { x: colPrecio, y: yPos - 12, size: 9, font: fontBold })
  page.drawText("Periodo", { x: colDias, y: yPos - 12, size: 9, font: fontBold })
  page.drawText("Importe", { x: colTotal, y: yPos - 12, size: 9, font: fontBold })
  
  yPos -= 25

  const dias = diasAlquiler(pedido.fecha_inicio, pedido.fecha_fin)

  let subtotalArticulos = 0

  // Items
  const gruposItems = agruparPorFamilia(
    items as any[],
    (it: any) => it.articulos?.categoria,
    (it: any) => it.articulo_nombre || it.articulos?.nombre || "",
  )
  for (const grupo of gruposItems) {
    if (yPos < 110) {
      page = pdfDoc.addPage([595, 842])
      yPos = height - 50
    }
    page.drawRectangle({ x: 45, y: yPos - 4, width: width - 90, height: 14, color: rgb(0.88, 0.92, 0.98) })
    page.drawText(truncate(String(grupo.nombre).toUpperCase(), 50), { x: colCodigo, y: yPos, size: 9, font: fontBold, color: rgb(0.1, 0.25, 0.55) })
    yPos -= 18
    for (const item of grupo.articulos as any[]) {
      if (yPos < 100) {
        // Nueva página si no hay espacio
        page = pdfDoc.addPage([595, 842])
        yPos = height - 50
      }

      const codigo = item.articulo_codigo || item.articulos?.codigo || '-'
      const nombre = item.articulo_nombre || item.articulos?.nombre || 'Sin nombre'
      const cantidad = item.cantidad || 0
      const precioUnitario = item.precio_unitario || 0
      const totalLinea = importeLinea(item, pedido.fecha_inicio, pedido.fecha_fin)

      subtotalArticulos += totalLinea

      page.drawText(truncate(codigo, 10), { x: colCodigo, y: yPos, size: 8, font })
      page.drawText(truncate(nombre, 30), { x: colDescripcion, y: yPos, size: 8, font })
      page.drawText(cantidad.toString(), { x: colCantidad, y: yPos, size: 8, font })
      page.drawText(formatCurrency(precioUnitario), { x: colPrecio, y: yPos, size: 8, font })
      page.drawText(periodo(item.tipo_facturacion, pedido.fecha_inicio, pedido.fecha_fin).texto, { x: colDias, y: yPos, size: 8, font })
      page.drawText(formatCurrency(totalLinea), { x: colTotal, y: yPos, size: 8, font })

      yPos -= 15
    }
  }

  // Línea separadora
  yPos -= 5
  page.drawLine({
    start: { x: 45, y: yPos },
    end: { x: width - 45, y: yPos },
    thickness: 1,
    color: rgb(0.7, 0.7, 0.7)
  })
  yPos -= 15

  // ============ EXTRAS ============
  
  let subtotalExtras = 0

  if (extras && extras.length > 0) {
    page.drawText("SERVICIOS ADICIONALES", {
      x: 50,
      y: yPos,
      size: 10,
      font: fontBold
    })
    yPos -= 18

    for (const extra of extras) {
      if (yPos < 100) {
        page = pdfDoc.addPage([595, 842])
        yPos = height - 50
      }

      // Mapear tipo_extra a nombres descriptivos
      let nombreExtra = ''
      if (extra.tipo_extra === 'limpieza') {
        nombreExtra = 'Limpieza'
      } else if (extra.tipo_extra === 'transporte_ida') {
        nombreExtra = 'Transporte de ida'
      } else if (extra.tipo_extra === 'transporte_vuelta') {
        nombreExtra = 'Transporte de vuelta'
      } else if (extra.tipo_extra === 'montaje') {
        nombreExtra = 'Montaje'
      } else if (extra.tipo_extra === 'desmontaje') {
        nombreExtra = 'Desmontaje'
      } else if (extra.tipo_extra === 'personal') {
        nombreExtra = 'Personal adicional'
      } else if (extra.tipo_extra === 'seguro') {
        nombreExtra = 'Seguro'
      } else if (extra.nombre || extra.descripcion) {
        nombreExtra = extra.nombre || extra.descripcion
      } else {
        nombreExtra = extra.tipo_extra || 'Extra'
      }

      const cantidad = extra.cantidad || 1
      const precio_unitario = extra.precio_unitario || extra.precio_base || 0
      const subtotal = importeExtra(extra, dias)

      subtotalExtras += subtotal

      page.drawText(`• ${nombreExtra}`, { x: colCodigo, y: yPos, size: 8, font })
      page.drawText(cantidad.toString(), { x: colCantidad, y: yPos, size: 8, font })
      page.drawText(formatCurrency(precio_unitario), { x: colPrecio, y: yPos, size: 8, font })
      // Lo que multiplica al precio además de la cantidad (días, artículos)
      const veces = cantidad * precio_unitario ? redondear(subtotal / (cantidad * precio_unitario)) : 1
      if (veces !== 1 && ["por_dia", "por_articulo"].includes(extra.tipo_calculo)) {
        page.drawText(extra.tipo_calculo === "por_dia" ? `${veces} días` : `${veces} art.`, { x: colDias, y: yPos, size: 8, font })
      }
      page.drawText(formatCurrency(subtotal), { x: colTotal, y: yPos, size: 8, font })

      yPos -= 15
    }

    yPos -= 5
    page.drawLine({
      start: { x: 45, y: yPos },
      end: { x: width - 45, y: yPos },
      thickness: 1,
      color: rgb(0.7, 0.7, 0.7)
    })
    yPos -= 15
  }

  // ============ TOTALES ============
  // Totales (≈50 pt), observaciones y recuadro de firma (hasta y=165) deben caber en esta página
  if (yPos < 225) {
    page = pdfDoc.addPage([595, 842])
    yPos = height - 60
  }
  
  const totalBase = redondear(subtotalArticulos + subtotalExtras)
  // IVA del cliente (21 % por defecto; 10 % o 0 % si así está en su ficha)
  const tipoIva = normalizarTipoIva(cliente?.tipo_iva)
  const iva = cuotaIva(totalBase, tipoIva)
  const totalFinal = totalBase + redondear(iva)

  const totalesLabelX = width - 220
  const totalesValueX = width - 110

  page.drawText("Subtotal:", { x: totalesLabelX, y: yPos, size: 10, font })
  page.drawText(formatCurrency(totalBase), { x: totalesValueX, y: yPos, size: 10, font })
  yPos -= 18

  page.drawText(`${etiquetaIva(tipoIva)}:`, { x: totalesLabelX, y: yPos, size: 10, font })
  page.drawText(formatCurrency(iva), { x: totalesValueX, y: yPos, size: 10, font })
  yPos -= 5

  page.drawLine({
    start: { x: totalesLabelX, y: yPos },
    end: { x: width - 50, y: yPos },
    thickness: 1.5,
    color: rgb(0.1, 0.3, 0.6)
  })
  yPos -= 18

  page.drawText("TOTAL:", { x: totalesLabelX, y: yPos, size: 12, font: fontBold, color: rgb(0.1, 0.3, 0.6) })
  page.drawText(formatCurrency(totalFinal), { x: totalesValueX, y: yPos, size: 12, font: fontBold, color: rgb(0.1, 0.3, 0.6) })
  if (tipoIva === 0 && cliente?.motivo_exencion) {
    yPos -= 14
    page.drawText(String(cliente.motivo_exencion).slice(0, 110), { x: 50, y: yPos, size: 7.5, font, color: rgb(0.35, 0.35, 0.35) })
  }

  // ============ PIE DE PÁGINA ============
  
  // Observaciones encima del recuadro de firma (que ocupa de y=50 a y=120)
  yPos = 155

  if (pedido.notas) {
    page.drawText("Observaciones:", { x: 50, y: yPos, size: 9, font: fontBold })
    yPos -= 12
    const notasLineas = wrapText(pedido.notas, 80)
    for (const linea of notasLineas.slice(0, 2)) {
      page.drawText(linea, { x: 50, y: yPos, size: 8, font })
      yPos -= 10
    }
  }

  // ============ SECCIÓN DE FIRMA ============
  if (pedido.firma_cliente || pedido.fecha_firma) {
    // Ya firmado: en lugar del QR y las instrucciones, los datos de la firma
    await dibujarPresupuestoFirmado({ pdfDoc, page, font, fontBold, width, firma: pedido.firma_cliente, fechaFirma: pedido.fecha_firma, color: rgb(0.1, 0.3, 0.6) })
  } else {
    yPos = 90
  
    // Generar código QR
    const baseUrl = data.baseUrl
    const firmaUrl = `${baseUrl}/pedidos/presupuesto/firmar/${pedido.id}`
  
    const qrSize = 70
    // Recuadro de instrucciones a la izquierda; el texto «Escanea para…» va entre el recuadro y el QR, sin solaparse
    const anchoRecuadro = width - qrSize - 230
    const xTextoQR = 50 + anchoRecuadro + 12
  
    try {
      // Generar QR como PNG
      const qrDataUrl = await QRCode.toDataURL(firmaUrl, {
        width: 80,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#FFFFFF'
        }
      })
    
      // Extraer los datos base64
      const qrBase64 = qrDataUrl.split(',')[1]
      const qrImageBytes = Buffer.from(qrBase64, 'base64')
      const qrImage = await pdfDoc.embedPng(qrImageBytes)
    
      // Dibujar QR en la esquina inferior derecha
      page.drawImage(qrImage, {
        x: width - qrSize - 55,
        y: 50,
        width: qrSize,
        height: qrSize,
      })
    
      // Texto al lado del QR
      page.drawText("Escanea para", {
        x: xTextoQR,
        y: 95,
        size: 9,
        font: fontBold,
        color: rgb(0.1, 0.3, 0.6)
      })
    
      page.drawText("firmar presupuesto", {
        x: xTextoQR,
        y: 83,
        size: 8,
        font,
        color: rgb(0.3, 0.3, 0.3)
      })
    } catch (error) {
      registrarErrorServidor("[PDF] Error generando QR:", error)
    }
  
    // Recuadro para firma (lado izquierdo)
    page.drawRectangle({
      x: 50,
      y: 50,
      width: anchoRecuadro,
      height: 70,
      borderColor: rgb(0.1, 0.3, 0.6),
      borderWidth: 1,
    })

    page.drawText("Para aceptar este presupuesto:", {
      x: 60,
      y: 105,
      size: 9,
      font: fontBold,
      color: rgb(0.1, 0.3, 0.6)
    })

    page.drawText("1. Escanee el código QR o acceda a:", {
      x: 60,
      y: 91,
      size: 8,
      font,
    })

    // URL acortada si es muy larga
    // El enlace completo, con la letra más pequeña si hace falta para que quepa en el recuadro
    let tamUrl = 7
    while (tamUrl > 5 && font.widthOfTextAtSize(firmaUrl, tamUrl) > anchoRecuadro - 20) tamUrl -= 0.5
    let urlCorta = firmaUrl
    while (urlCorta.length > 10 && font.widthOfTextAtSize(urlCorta, tamUrl) > anchoRecuadro - 20) urlCorta = urlCorta.slice(0, -4) + '...'
    page.drawText(urlCorta, {
      x: 60,
      y: 79,
      size: tamUrl,
      font,
      color: rgb(0, 0, 0.8)
    })
  
    page.drawText("2. Escriba el código que recibirá por WhatsApp y firme", {
      x: 60,
      y: 67,
      size: 8,
      font,
    })
  
    page.drawText("3. El pedido quedará registrado con su conformidad", {
      x: 60,
      y: 55,
      size: 8,
      font,
    })

  }

  // Texto adicional al pie
  page.drawText("Validez del presupuesto: 15 días", {
    x: 50,
    y: 35,
    size: 7,
    font,
    color: rgb(0.5, 0.5, 0.5)
  })

  page.drawText(`Presupuesto generado el ${new Date().toLocaleDateString('es-ES')}`, {
    x: width - 200,
    y: 35,
    size: 7,
    font,
    color: rgb(0.5, 0.5, 0.5)
  })
  

  return await pdfDoc.save()
}

// ============ UTILIDADES ============

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount) + ' €'
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.substring(0, maxLength - 3) + '...'
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let currentLine = ''

  for (const word of words) {
    if ((currentLine + word).length > maxChars) {
      if (currentLine) lines.push(currentLine.trim())
      currentLine = word + ' '
    } else {
      currentLine += word + ' '
    }
  }

  if (currentLine) lines.push(currentLine.trim())
  return lines
}

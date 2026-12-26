import { createPrivateKey, createPublicKey, createHmac, sign as firmar } from "crypto"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { dispositivoDe, sha256, verificarCadena, type EventoFirma } from "@/lib/firma-evidencias"

const NOMBRES_EVENTO: Record<string, string> = {
  enlace_emitido: "Enlace de firma emitido",
  enlace_abierto: "Enlace abierto",
  consentimiento_aceptado: "Consentimiento aceptado",
  firma_registrada: "Firma registrada",
  expediente_completado: "Expediente completado",
  email_enviado: "Copia enviada por email",
  codigo_enviado: "Codigo de acceso enviado al movil",
  codigo_verificado: "Codigo de acceso verificado",
  codigo_incorrecto: "Codigo de acceso incorrecto",
  documento_visto: "Documento abierto por el firmante",
}

const fh = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-"

/** Helvetica estándar solo admite WinAnsi: se descartan los caracteres fuera de ese rango. */
const limpio = (t: any) => String(t ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?")

export interface DatosInformeFirma {
  albaranId: string
  albaran: any
  firma: any
  eventos: EventoFirma[]
  empresa: string
  cliente: string
  /** Textos para documentos que no son albaranes (presupuestos) */
  textos?: {
    asunto: string
    referencia: string
    documento: string
    pie: string
    modalidad?: string
  }
}

/** Construye el PDF del informe de evidencias de firma de un albarán. */
export async function construirInformeFirma(d: DatosInformeFirma): Promise<Uint8Array> {
  const { albaranId, albaran, firma, eventos, empresa, cliente, textos } = d
  const cadena = verificarCadena(eventos)
  const evFirma = eventos.find((e) => e.tipo === "firma_registrada")
  const evConsent = eventos.find((e) => e.tipo === "consentimiento_aceptado")
  const evCompletado = eventos.find((e) => e.tipo === "expediente_completado")
  const huellaFirmaGuardada = evFirma?.datos?.firma_sha256 as string | undefined
  const huellaFirmaActual = firma?.firma ? sha256(firma.firma) : undefined
  const firmaIntegra = !!huellaFirmaGuardada && huellaFirmaGuardada === huellaFirmaActual
  const tsFirma = firma?.timestamp || evFirma?.creado_en || null
  const generado = new Date().toISOString()

  // ---------- PDF ----------
  const pdf = await PDFDocument.create()
  const fR = await pdf.embedFont(StandardFonts.Helvetica)
  const fB = await pdf.embedFont(StandardFonts.HelveticaBold)
  const fM = await pdf.embedFont(StandardFonts.Courier)
  const W = 595.28
  const H = 841.89
  const M = 40
  const contenido: string[] = [] // todo lo que se imprime: base de la huella del informe
  let page!: PDFPage
  let y = 0
  let nPag = 0
  const nuevaPagina = () => {
    page = pdf.addPage([W, H])
    nPag++
    y = H - 48
  }
  const asegurar = (alto: number) => {
    if (y - alto < 50) nuevaPagina()
  }
  const texto = (t: string, x: number, size = 9, font: PDFFont = fR, color = rgb(0.1, 0.1, 0.1)) => {
    page.drawText(limpio(t), { x, y, size, font, color })
  }
  const ajustar = (t: string, ancho: number, size: number, font: PDFFont): string[] => {
    const lineas: string[] = []
    let actual = ""
    for (const pal of limpio(t).split(/\s+/)) {
      const prueba = actual ? actual + " " + pal : pal
      if (font.widthOfTextAtSize(prueba, size) > ancho && actual) {
        lineas.push(actual)
        actual = pal
      } else actual = prueba
      // palabras muy largas (hashes): se trocean
      while (font.widthOfTextAtSize(actual, size) > ancho) {
        let corte = actual.length
        while (corte > 1 && font.widthOfTextAtSize(actual.slice(0, corte), size) > ancho) corte--
        lineas.push(actual.slice(0, corte))
        actual = actual.slice(corte)
      }
    }
    if (actual) lineas.push(actual)
    return lineas
  }
  const parrafo = (t: string, size = 9, font: PDFFont = fR, x = M, ancho = W - 2 * M, color = rgb(0.1, 0.1, 0.1)) => {
    contenido.push(t)
    for (const l of ajustar(t, ancho, size, font)) {
      asegurar(size + 4)
      texto(l, x, size, font, color)
      y -= size + 3.5
    }
  }
  const titulo = (n: number, t: string, sub?: string) => {
    asegurar(50)
    y -= 8
    contenido.push(`${n} ${t}`)
    texto(`${n}  ${t}`, M, 13, fB, rgb(0.05, 0.2, 0.45))
    y -= 16
    if (sub) parrafo(sub, 8.5, fR, M, W - 2 * M, rgb(0.4, 0.4, 0.4))
    y -= 2
  }
  const linea = () => {
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) })
    y -= 6
  }
  const campo = (k: string, v: string) => {
    asegurar(24)
    texto(k.toUpperCase(), M, 7, fB, rgb(0.45, 0.45, 0.45))
    y -= 11
    parrafo(v, 10, fB)
    y -= 3
  }

  nuevaPagina()
  texto(empresa.toUpperCase(), M, 11, fB, rgb(0.05, 0.2, 0.45))
  y -= 24
  texto("INFORME DE EVIDENCIAS DE FIRMA", M, 20, fB)
  y -= 16
  texto("Documento generado automaticamente", M, 9, fR, rgb(0.4, 0.4, 0.4))
  const okGlobal = cadena.valida && (eventos.length > 0 || true)
  page.drawRectangle({ x: W - M - 120, y: y - 2, width: 120, height: 20, color: rgb(0.85, 0.95, 0.85) })
  texto("FIRMADO", W - M - 88, 11, fB, rgb(0.1, 0.5, 0.2))
  y -= 26
  linea()

  campo("Expediente", albaranId.slice(0, 8).toUpperCase())
  campo("Asunto", textos?.asunto ?? `Albaran ${albaran.numero_albaran || ""} (${albaran.tipo || ""}) - ${cliente}`)
  campo("Referencia de la aplicacion", textos?.referencia ?? `${albaran.pedido?.numero_pedido || albaran.pedido_id || "-"}`)
  campo("Identificador del expediente", albaranId)
  campo("Modalidad", textos?.modalidad ?? "firma presencial/remota mediante enlace o QR")
  campo("Creado", fh(eventos[0]?.creado_en || albaran.created_at))
  campo("Completado", fh(evCompletado?.creado_en || tsFirma))
  campo("Informe generado", fh(generado))
  campo("Firmantes / eventos registrados", `1 firmante - ${eventos.length} eventos`)
  campo(
    "Cadena de evidencias",
    eventos.length === 0
      ? "SIN CRONOLOGIA (albaran firmado antes de activarse el registro de evidencias)"
      : cadena.valida ? "VALIDA" : `ROTA en el evento ${cadena.fallaEn}`,
  )

  // 1 Firmantes
  titulo(1, "Firmantes", "Metodo utilizado y representacion grafica registrada.")
  asegurar(150)
  const filaTop = y
  parrafo(`1. ${firma.nombre || "-"}`, 11, fB)
  parrafo(`FIRMADO - firma manuscrita (dibujada) - documento de identidad: ${firma.dni || "-"} - ${fh(tsFirma)}`, 9)
  parrafo(`firmado desde ${dispositivoDe(evFirma?.user_agent)}`, 9, fR, M, W - 2 * M, rgb(0.4, 0.4, 0.4))
  parrafo(`huella de la firma ${huellaFirmaGuardada ? huellaFirmaGuardada.slice(0, 40) + "..." : (huellaFirmaActual || "-").slice(0, 40) + "... (calculada ahora; sin registro previo)"}`, 8, fM, M, W - 2 * M, rgb(0.3, 0.3, 0.3))
  if (huellaFirmaGuardada) parrafo(firmaIntegra ? "La firma almacenada coincide con la huella registrada en el momento de firmar." : "ATENCION: la firma almacenada NO coincide con la huella registrada al firmar.", 8.5, fB, M, W - 2 * M, firmaIntegra ? rgb(0.1, 0.5, 0.2) : rgb(0.7, 0.1, 0.1))
  if (typeof firma.firma === "string" && firma.firma.startsWith("data:image/png")) {
    try {
      const img = await pdf.embedPng(Buffer.from(firma.firma.split(",")[1], "base64"))
      const alto = 70
      const ancho = Math.min(220, (img.width / img.height) * alto)
      asegurar(alto + 10)
      page.drawRectangle({ x: M, y: y - alto, width: 230, height: alto, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.7 })
      page.drawImage(img, { x: M + 5, y: y - alto + 2, width: ancho, height: alto - 4 })
      y -= alto + 8
    } catch {
      /* firma ilegible: se omite el dibujo */
    }
  }
  void filaTop

  // 2 Documentos
  titulo(2, "Documento", `Huella SHA-256 del contenido del ${textos ? "presupuesto" : "albaran"} en el momento de firmar. Cualquier cambio posterior produce otra huella.`)
  const huellaCont = evFirma?.datos?.contenido_sha256
  parrafo(textos?.documento ?? `Albaran ${albaran.numero_albaran || ""} - tipo ${albaran.tipo || "-"} - ${albaran.direccion_entrega || "sin direccion"}`, 9, fB)
  parrafo(`HUELLA SHA-256 DEL CONTENIDO AL FIRMAR`, 7, fB, M, W - 2 * M, rgb(0.45, 0.45, 0.45))
  parrafo(huellaCont || "no disponible (firmado antes de activarse el registro de evidencias)", 8, fM)

  // 3 Dispositivos y conexiones
  titulo(3, "Dispositivos y conexiones", "Datos tecnicos observados por el servidor: tipo de dispositivo, sistema, navegador y direccion de red.")
  const accesos = eventos.filter((e) => e.tipo === "enlace_abierto")
  const delFirmante = eventos.filter((e) =>
    ["enlace_abierto", "codigo_verificado", "codigo_incorrecto", "documento_visto", "consentimiento_aceptado", "firma_registrada"].includes(e.tipo),
  )
  if (delFirmante.length === 0) parrafo("Sin conexiones registradas.", 9)
  else {
    const primera = delFirmante[0]
    const ultima = delFirmante[delFirmante.length - 1]
    parrafo(`${firma.nombre || "Firmante"}: ${accesos.length} accesos al enlace - primera conexion ${fh(primera.creado_en)} - ultima ${fh(ultima.creado_en)}`, 9, fB)
    parrafo(`Direccion IP: ${ultima.ip || "-"} - Dispositivo: ${dispositivoDe(ultima.user_agent)}`, 9)
    // Todas las IP y dispositivos distintos desde los que actuó el firmante
    const distintos = [...new Map(delFirmante.map((e) => [`${e.ip}|${e.user_agent}`, e])).values()]
    if (distintos.length > 1) for (const e of distintos) parrafo(`- ${e.ip || "-"} - ${dispositivoDe(e.user_agent)} - desde ${fh(e.creado_en)}`, 8.5)
    const verif = eventos.find((e) => e.tipo === "codigo_verificado")
    if (verif) parrafo(`Identidad verificada con codigo de un solo uso enviado al movil el ${fh(verif.creado_en)} (IP ${verif.ip || "-"}).`, 9, fB)
  }

  // 4 Comunicaciones
  titulo(4, "Comunicaciones enviadas", "Codigos de acceso y copias enviados por la plataforma.")
  const emails = eventos.filter((e) => e.tipo === "email_enviado")
  const codigos = eventos.filter((e) => e.tipo === "codigo_enviado")
  if (emails.length === 0 && codigos.length === 0) parrafo("Sin envios: el enlace se entrego en mano o por codigo QR.", 9)
  for (const e of codigos) parrafo(`${fh(e.creado_en)} - ${e.datos?.canal || "whatsapp"} - movil ${e.datos?.telefono || "-"} - codigo de acceso enviado por ${e.actor || "-"} - valido hasta ${fh(e.datos?.caduca)}`, 9)
  for (const e of emails) parrafo(`${fh(e.creado_en)} - email - ${e.datos?.destinatario || "-"} - ${e.datos?.estado || "enviado"} - id proveedor ${e.datos?.id_proveedor || "-"}`, 9)

  // 5 Cronología
  titulo(5, "Cronologia de eventos", `Secuencia completa (${eventos.length} eventos). Cada uno incluye el hash del anterior. Horas en hora peninsular (Europe/Madrid).`)
  if (eventos.length === 0) parrafo("No hay eventos: este albaran se firmo antes de activarse el registro de evidencias. Solo constan los datos de la firma guardada.", 9)
  const colX = [M, M + 24, M + 118, M + 262, W - M - 90]
  const cab = (cols: string[]) => {
    asegurar(16)
    cols.forEach((c, i) => texto(c, colX[i], 7.5, fB, rgb(0.45, 0.45, 0.45)))
    y -= 11
  }
  if (eventos.length) cab(["#", "FECHA Y HORA", "EVENTO", "ACTOR", "IP"])
  for (const e of eventos as EventoFirma[]) {
    contenido.push(`${e.seq}|${e.creado_en}|${e.tipo}|${e.actor}|${e.ip}|${e.hash}`)
    asegurar(14)
    texto(String(e.seq), colX[0], 8)
    texto(fh(e.creado_en), colX[1], 8)
    texto(NOMBRES_EVENTO[e.tipo] || e.tipo, colX[2], 8)
    texto((e.actor || "-").slice(0, 28), colX[3], 8)
    texto(e.ip || "-", colX[4], 8)
    y -= 11.5
  }

  // 6 Integridad
  const huellaInforme = sha256(contenido.join("\n") + "|" + generado)
  titulo(6, "Integridad y verificacion", "Sello del servicio sobre el conjunto de evidencias.")
  asegurar(60)
  parrafo(
    eventos.length === 0
      ? "CADENA DE EVIDENCIAS: SIN DATOS"
      : cadena.valida
        ? `CADENA DE EVIDENCIAS VALIDA - ${eventos.length} eventos encadenados correctamente mediante SHA-256: ningun registro ha sido modificado ni eliminado.`
        : `CADENA DE EVIDENCIAS ROTA en el evento ${cadena.fallaEn}: algun registro ha sido alterado.`,
    9.5,
    fB,
    M,
    W - 2 * M,
    cadena.valida && eventos.length ? rgb(0.1, 0.5, 0.2) : rgb(0.7, 0.1, 0.1),
  )
  parrafo(`Huella de este informe: ${huellaInforme}`, 8, fM)
  const pem = (process.env.FIRMA_INFORME_ED25519_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim()
  try {
    if (pem) {
      const priv = createPrivateKey(pem)
      const firmaInforme = firmar(null, Buffer.from(huellaInforme), priv).toString("base64")
      const pub = createPublicKey(priv).export({ type: "spki", format: "pem" }).toString()
      parrafo("Firma Ed25519 del informe", 9, fB)
      parrafo(firmaInforme, 8, fM)
      parrafo("Clave publica del servicio:", 8.5, fB)
      for (const l of pub.trim().split("\n")) parrafo(l, 8, fM)
    } else {
      const sello = createHmac("sha256", process.env.SESSION_SECRET || "sin-clave").update(huellaInforme).digest("hex")
      parrafo("Sello HMAC-SHA256 del servidor (sin clave Ed25519 configurada; solo verificable por quien tenga la clave del servidor):", 8.5, fB)
      parrafo(sello, 8, fM)
    }
  } catch {
    parrafo("No se pudo firmar el informe (revisar FIRMA_INFORME_ED25519_PRIVATE_KEY).", 8.5, fR, M, W - 2 * M, rgb(0.7, 0.1, 0.1))
  }
  y -= 6
  parrafo("Aviso legal", 9, fB)
  parrafo(
    "Firma electronica simple. Este sistema registra evidencias tecnicas del proceso (accesos, fecha y hora, metodo de firma y huellas del documento), pero no verifica la identidad del firmante ni constituye firma electronica cualificada. Las fechas y horas las registra este sistema. La direccion IP, el tipo de dispositivo y el navegador son los observados en la conexion. El envio de un enlace por correo o QR no demuestra por si solo la identidad de quien lo utiliza.",
    7.5,
    fR,
    M,
    W - 2 * M,
    rgb(0.35, 0.35, 0.35),
  )

  // pie en todas las páginas
  const paginas = pdf.getPages()
  paginas.forEach((p, i) => {
    p.drawText(limpio(`${empresa} - ${textos?.pie ?? `albaran ${albaran.numero_albaran || ""}`} - expediente ${albaranId.slice(0, 8)} - informe de evidencias ${i + 1} / ${paginas.length}`), {
      x: M,
      y: 24,
      size: 7.5,
      font: fR,
      color: rgb(0.5, 0.5, 0.5),
    })
  })

  return await pdf.save()
}

import { rgb, type PDFDocument, type PDFFont, type PDFPage, type RGB } from "pdf-lib"

/** Datos que guarda la página pública de firma en firma_cliente (JSON). */
export interface DatosFirmaPresupuesto {
  firma?: string
  nombre?: string
  dni?: string
  observaciones?: string
  fecha?: string
}

export function leerFirmaPresupuesto(valor: unknown): DatosFirmaPresupuesto | null {
  if (!valor) return null
  try {
    const d = typeof valor === "string" ? JSON.parse(valor) : valor
    return d && typeof d === "object" ? (d as DatosFirmaPresupuesto) : null
  } catch {
    return null
  }
}

const fechaHora = (s?: string | null) =>
  s
    ? new Date(s).toLocaleString("es-ES", {
        timeZone: "Europe/Madrid",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : ""

/** Texto seguro para las fuentes estándar del PDF (WinAnsi): quita lo que no se puede dibujar. */
const textoPdf = (s: unknown, max = 80) =>
  String(s ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\u00A0-\u00FF€]/g, "")
    .slice(0, max)

/**
 * Pie del presupuesto ya firmado: en lugar del QR y las instrucciones, un recuadro
 * «PRESUPUESTO ACEPTADO Y FIRMADO» con nombre, DNI/NIF, fecha y la imagen de la firma.
 * Ocupa la misma zona que el bloque de firma (y de 50 a 120).
 */
export async function dibujarPresupuestoFirmado(opts: {
  pdfDoc: PDFDocument
  page: PDFPage
  font: PDFFont
  fontBold: PDFFont
  width: number
  firma: unknown
  fechaFirma?: string | null
  color: RGB
}) {
  const { pdfDoc, page, font, fontBold, width, color } = opts
  const d = leerFirmaPresupuesto(opts.firma) || {}

  page.drawRectangle({ x: 50, y: 50, width: width - 100, height: 70, borderColor: color, borderWidth: 1.5 })
  page.drawText("PRESUPUESTO ACEPTADO Y FIRMADO POR EL CLIENTE", { x: 60, y: 105, size: 9, font: fontBold, color })
  page.drawText(`Nombre: ${textoPdf(d.nombre, 50) || "-"}`, { x: 60, y: 91, size: 8, font })
  page.drawText(`DNI/NIF: ${textoPdf(d.dni, 30) || "-"}`, { x: 60, y: 79, size: 8, font })
  page.drawText(`Fecha de firma: ${fechaHora(opts.fechaFirma || d.fecha) || "-"}`, { x: 60, y: 67, size: 8, font })
  page.drawText("Firmado electrónicamente desde el enlace del presupuesto", { x: 60, y: 55, size: 7, font, color: rgb(0.4, 0.4, 0.4) })

  // Imagen de la firma a la derecha (solo PNG/JPEG incrustados, como los genera la página de firma)
  const m = typeof d.firma === "string" ? d.firma.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/) : null
  if (m) {
    try {
      const bytes = Buffer.from(m[2], "base64")
      const img = m[1] === "png" ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes)
      const maxW = 170
      const maxH = 60
      const escala = Math.min(maxW / img.width, maxH / img.height, 1)
      const w = img.width * escala
      const h = img.height * escala
      page.drawImage(img, { x: width - 60 - w, y: 55 + (maxH - h) / 2, width: w, height: h })
    } catch (e) {
      console.error("[PDF] No se pudo incrustar la firma:", e)
    }
  }
}

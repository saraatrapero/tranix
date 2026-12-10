import { agruparPorFamilia } from "./familias"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from "pdf-lib"

export interface ArticuloCatalogo {
  codigo?: string | null
  nombre: string
  descripcion?: string | null
  categoria?: string | null
  precio_dia?: number | string | null
  precios?: Record<string, { activo?: boolean; valor?: number | string }> | null
  imagenes?: string[] | null
}

export interface OpcionesCatalogo {
  titulo: string
  empresa: string
  /** bytes de imagen ya descargados, por URL (jpg/png). Lo que falte se dibuja como hueco. */
  imagenes: Map<string, Uint8Array>
  fecha?: string
}

const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 40
const COLS = 2
const ROWS = 3
const HEADER_H = 60
const GAP = 16

// pdf-lib con fuentes estándar solo admite WinAnsi: se sustituye lo demás.
export function limpiarTexto(s: unknown): string {
  return String(s ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/€/g, "EUR")
    .replace(/[^\x20-\x7E -ÿ]/g, "?")
    .trim()
}

function ajustar(texto: string, font: PDFFont, size: number, ancho: number, maxLineas: number): string[] {
  const palabras = limpiarTexto(texto).split(" ").filter(Boolean)
  const lineas: string[] = []
  let actual = ""
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p
    if (font.widthOfTextAtSize(prueba, size) <= ancho) {
      actual = prueba
    } else {
      if (actual) lineas.push(actual)
      actual = p
      // palabra más larga que la línea: recortar
      while (font.widthOfTextAtSize(actual, size) > ancho && actual.length > 1) actual = actual.slice(0, -1)
    }
    if (lineas.length === maxLineas) break
  }
  if (actual && lineas.length < maxLineas) lineas.push(actual)
  if (lineas.length === maxLineas && palabras.join(" ").length > lineas.join(" ").length) {
    let ult = lineas[maxLineas - 1]
    while (ult.length > 1 && font.widthOfTextAtSize(ult + "...", size) > ancho) ult = ult.slice(0, -1)
    lineas[maxLineas - 1] = ult + "..."
  }
  return lineas
}

const ETIQUETAS: Record<string, string> = { dia: "dia", hora: "hora", metro: "metro", evento: "evento", mes: "mes", semana: "semana" }

export function textoPrecio(a: ArticuloCatalogo): string {
  const dia = Number(a.precio_dia)
  if (dia > 0) return `${dia.toFixed(2)} EUR / dia`
  const activo = Object.entries(a.precios || {}).find(([, v]) => v?.activo && Number(v.valor) > 0)
  if (activo) return `${Number(activo[1].valor).toFixed(2)} EUR / ${ETIQUETAS[activo[0]] ?? limpiarTexto(activo[0])}`
  return "Consultar precio"
}

async function incrustar(pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage | null> {
  try {
    return await pdf.embedJpg(bytes)
  } catch {
    try {
      return await pdf.embedPng(bytes)
    } catch {
      return null // webp u otros formatos no soportados
    }
  }
}

export async function generarCatalogoPdf(articulos: ArticuloCatalogo[], op: OpcionesCatalogo): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold)

  const celdaW = (PAGE_W - 2 * MARGIN - GAP * (COLS - 1)) / COLS
  const celdaH = (PAGE_H - 2 * MARGIN - HEADER_H - GAP * (ROWS - 1)) / ROWS
  const porPagina = COLS * ROWS
  // Cada familia empieza en página nueva y ocupa tantas páginas como necesite
  const paginasDef: { familia: string; lote: ArticuloCatalogo[] }[] = []
  for (const g of agruparPorFamilia(articulos, (a) => a.categoria, (a) => a.nombre)) {
    for (let i = 0; i < g.articulos.length; i += porPagina) {
      paginasDef.push({ familia: g.nombre, lote: g.articulos.slice(i, i + porPagina) })
    }
  }
  if (paginasDef.length === 0) paginasDef.push({ familia: "", lote: [] })
  const paginas = paginasDef.length
  const cacheImg = new Map<string, PDFImage | null>()

  for (let p = 0; p < paginas; p++) {
    const page = pdf.addPage([PAGE_W, PAGE_H])
    const { familia, lote } = paginasDef[p]
    if (familia) {
      const f = limpiarTexto(familia)
      page.drawText(f, { x: PAGE_W - MARGIN - negrita.widthOfTextAtSize(f, 16), y: PAGE_H - MARGIN - 18, size: 16, font: negrita, color: rgb(0.1, 0.35, 0.65) })
    }
    page.drawText(limpiarTexto(op.titulo), { x: MARGIN, y: PAGE_H - MARGIN - 18, size: 20, font: negrita, color: rgb(0.1, 0.1, 0.1) })
    page.drawText(limpiarTexto(op.empresa), { x: MARGIN, y: PAGE_H - MARGIN - 36, size: 10, font: normal, color: rgb(0.4, 0.4, 0.4) })
    const pie = `${op.fecha ? limpiarTexto(op.fecha) + "  -  " : ""}Pagina ${p + 1} de ${paginas}`
    page.drawText(pie, { x: PAGE_W - MARGIN - normal.widthOfTextAtSize(pie, 8), y: MARGIN - 20, size: 8, font: normal, color: rgb(0.5, 0.5, 0.5) })
    page.drawLine({ start: { x: MARGIN, y: PAGE_H - MARGIN - 46 }, end: { x: PAGE_W - MARGIN, y: PAGE_H - MARGIN - 46 }, thickness: 0.8, color: rgb(0.8, 0.8, 0.8) })

    for (let i = 0; i < lote.length; i++) {
      const a = lote[i]
      const col = i % COLS
      const fila = Math.floor(i / COLS)
      const x = MARGIN + col * (celdaW + GAP)
      const yTop = PAGE_H - MARGIN - HEADER_H - fila * (celdaH + GAP)
      const yBase = yTop - celdaH

      page.drawRectangle({ x, y: yBase, width: celdaW, height: celdaH, borderColor: rgb(0.85, 0.85, 0.85), borderWidth: 0.8 })

      const imgH = celdaH * 0.58
      const url = a.imagenes?.[0]
      let img: PDFImage | null = null
      if (url && op.imagenes.has(url)) {
        if (!cacheImg.has(url)) cacheImg.set(url, await incrustar(pdf, op.imagenes.get(url)!))
        img = cacheImg.get(url) ?? null
      }
      if (img) {
        const esc = Math.min((celdaW - 12) / img.width, (imgH - 12) / img.height)
        const w = img.width * esc
        const h = img.height * esc
        page.drawImage(img, { x: x + (celdaW - w) / 2, y: yTop - 6 - h - (imgH - 12 - h) / 2, width: w, height: h })
      } else {
        page.drawRectangle({ x: x + 6, y: yTop - imgH, width: celdaW - 12, height: imgH - 6, color: rgb(0.95, 0.95, 0.95) })
        const t = "Sin imagen"
        page.drawText(t, { x: x + (celdaW - normal.widthOfTextAtSize(t, 9)) / 2, y: yTop - imgH / 2, size: 9, font: normal, color: rgb(0.6, 0.6, 0.6) })
      }

      let y = yTop - imgH - 12
      for (const l of ajustar(a.nombre, negrita, 11, celdaW - 16, 2)) {
        page.drawText(l, { x: x + 8, y, size: 11, font: negrita, color: rgb(0.1, 0.1, 0.1) })
        y -= 13
      }
      for (const l of ajustar(a.descripcion || "", normal, 8, celdaW - 16, 2)) {
        page.drawText(l, { x: x + 8, y, size: 8, font: normal, color: rgb(0.3, 0.3, 0.3) })
        y -= 10
      }
      page.drawText(textoPrecio(a), { x: x + 8, y: yBase + 8, size: 10, font: negrita, color: rgb(0.1, 0.35, 0.65) })
    }
  }
  return pdf.save()
}

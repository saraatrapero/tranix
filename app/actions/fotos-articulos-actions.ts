"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { getArticulos } from "./articulos-actions"
import type { ImagenStock } from "./upload-actions"
import { claveGrupoArticulo } from "@/lib/agrupar-articulos"
import { buscarFotosStock, consultaEnIngles, fotoCoincide, type FotoStock } from "@/lib/fotos-stock"

export interface PropuestaFoto {
  id: string
  nombre: string
  consulta: string
  candidatas: ImagenStock[]
}

const LOTE = 12
const LOTE_AUTO = 4
/** Máximo de fotos que la IA revisa por artículo */
const MAX_REVISADAS = 5

function consultaDe(nombre: string): string {
  return nombre
    .replace(/\(\s*copia\s*\)/gi, "")
    .replace(/[\s\-_#.]*\d+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

const sinFotoDe = (articulos: any[], excluir: Set<string> = new Set()) =>
  articulos.filter(
    (a) =>
      a.activo !== false &&
      !excluir.has(a.id) &&
      !(Array.isArray(a.imagenes) && a.imagenes.length > 0) &&
      !String(a.imagen_url ?? "").trim(),
  )

interface Busqueda {
  consulta: string
  fotos: FotoStock[]
  sinProveedores: boolean
}

/** Busca fotos para un artículo: traduce la consulta (si hay IA), busca y, si no hay nada, reintenta con el nombre en español. */
async function buscarParaArticulo(a: any): Promise<Busqueda> {
  const nombre = String(a.nombre || "")
  const base = consultaDe(nombre)
  const en = await consultaEnIngles(base, a.descripcion)
  const consultas = [en, base].filter((q): q is string => !!q && q.length >= 2)
  let sinProveedores = false
  for (const q of consultas) {
    const r = await buscarFotosStock(q, 8)
    sinProveedores = r.sinProveedores
    if (r.fotos.length) return { consulta: q, fotos: r.fotos, sinProveedores }
  }
  return { consulta: consultas[0] || base, fotos: [], sinProveedores }
}

/** Ordena las candidatas: primero las que la IA confirma. Devuelve también si hubo comprobación real. */
async function verificar(fotos: FotoStock[], a: any): Promise<{ ordenadas: FotoStock[]; confirmadas: number; comprobado: boolean }> {
  const revisar = fotos.slice(0, MAX_REVISADAS)
  const resultados = await Promise.all(revisar.map((f) => fotoCoincide(f, String(a.nombre || ""), a.descripcion)))
  const comprobado = resultados.some((r) => r !== null)
  const buenas = revisar.filter((_, i) => resultados[i] === true)
  const resto = fotos.filter((f) => !buenas.includes(f))
  return { ordenadas: [...buenas, ...resto], confirmadas: buenas.length, comprobado }
}

/**
 * Propone fotos de stock para artículos sin imagen. Solo lee y busca; la foto se importa y
 * asigna desde la pantalla, tras revisar. Las que la IA confirma salen primero.
 */
export async function proponerFotosArticulos(): Promise<{
  success: boolean
  data?: PropuestaFoto[]
  pendientes?: number
  error?: string
}> {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error }

  const cat = await getArticulos()
  if (!cat.success || !Array.isArray(cat.data)) return { success: false, error: "No se pudo leer el catálogo" }

  const sinFoto = sinFotoDe(cat.data as any[])
  if (sinFoto.length === 0) return { success: true, data: [], pendientes: 0 }

  const cache = new Map<string, { consulta: string; candidatas: FotoStock[] }>()
  const salida: PropuestaFoto[] = []
  for (const a of sinFoto.slice(0, LOTE)) {
    const clave = claveGrupoArticulo(String(a.nombre || ""), a.categoria)
    let hit = cache.get(clave)
    if (!hit) {
      const b = await buscarParaArticulo(a)
      if (b.sinProveedores) {
        return { success: false, error: "No hay resultados y no hay ninguna clave de fotos configurada (PIXABAY_API_KEY o UNSPLASH_ACCESS_KEY)" }
      }
      const v = await verificar(b.fotos, a)
      hit = { consulta: b.consulta, candidatas: v.ordenadas.slice(0, 4) }
      cache.set(clave, hit)
    }
    salida.push({ id: a.id, nombre: String(a.nombre || ""), consulta: hit.consulta, candidatas: hit.candidatas })
  }
  return { success: true, data: salida, pendientes: sinFoto.length }
}

export interface ResultadoLoteFotos {
  success: boolean
  error?: string
  asignados: number
  /** ids sin foto adecuada o con error: no reintentar */
  omitidos: string[]
  /** artículos sin foto que quedan por tratar (sin contar los excluidos) */
  restantes: number
}

/**
 * Asigna automáticamente una foto de stock a artículos sin imagen, en lotes pequeños.
 * Con IA configurada solo se asigna una foto que la IA confirme que muestra el artículo
 * (si no hay ninguna, se omite el artículo en lugar de poner una foto equivocada).
 */
export async function asignarFotosLote(excluir: string[] = []): Promise<ResultadoLoteFotos> {
  const vacio = { asignados: 0, omitidos: [] as string[], restantes: 0 }
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error, ...vacio }

  const cat = await getArticulos()
  if (!cat.success || !Array.isArray(cat.data)) return { success: false, error: "No se pudo leer el catálogo", ...vacio }
  const sinFoto = sinFotoDe(cat.data as any[], new Set(excluir))
  if (sinFoto.length === 0) return { success: true, ...vacio }

  const { importarImagenStock } = await import("./upload-actions")
  const { updateArticulo } = await import("./articulos-actions")

  const lote = sinFoto.slice(0, LOTE_AUTO)
  const urlPorClave = new Map<string, string | null>()
  let asignados = 0
  const omitidos: string[] = []

  for (const a of lote) {
    const clave = claveGrupoArticulo(String(a.nombre || ""), a.categoria)
    let url = urlPorClave.get(clave)
    if (url === undefined) {
      url = null
      const b = await buscarParaArticulo(a)
      if (b.sinProveedores) {
        return {
          success: false,
          error: "No hay resultados y no hay ninguna clave de fotos configurada (PIXABAY_API_KEY o UNSPLASH_ACCESS_KEY)",
          asignados,
          omitidos,
          restantes: sinFoto.length - asignados - omitidos.length,
        }
      }
      if (b.fotos.length) {
        const v = await verificar(b.fotos, a)
        // Con IA: solo fotos confirmadas. Sin IA: la primera (el orden de proveedores ya prioriza relevancia).
        const elegida = v.comprobado ? (v.confirmadas > 0 ? v.ordenadas[0] : null) : v.ordenadas[0]
        if (elegida) {
          const imp = await importarImagenStock(elegida.url)
          if (imp.success && imp.url) url = imp.url
        }
      }
      urlPorClave.set(clave, url)
    }
    if (!url) {
      omitidos.push(a.id)
      continue
    }
    const res: any = await updateArticulo(a.id, { imagenes: [url] })
    if (res?.success) asignados++
    else omitidos.push(a.id)
  }

  return { success: true, asignados, omitidos, restantes: Math.max(0, sinFoto.length - lote.length) }
}

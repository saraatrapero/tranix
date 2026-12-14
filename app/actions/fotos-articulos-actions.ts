"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { getArticulos } from "./articulos-actions"
import { buscarImagenesStock, type ImagenStock } from "./upload-actions"
import { claveGrupoArticulo } from "@/lib/agrupar-articulos"

export interface PropuestaFoto {
  id: string
  nombre: string
  consulta: string
  candidatas: ImagenStock[]
}

const LOTE = 12

function consultaDe(nombre: string): string {
  return nombre
    .replace(/\(\s*copia\s*\)/gi, "")
    .replace(/[\s\-_#.]*\d+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Propone fotos de stock (Pixabay) para artículos sin imagen, buscando por su nombre.
 * Solo lee y busca; la foto se importa y se asigna desde la pantalla, tras revisar.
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

  const sinFoto = (cat.data as any[]).filter(
    (a) => a.activo !== false && !(Array.isArray(a.imagenes) && a.imagenes.length > 0) && !String(a.imagen_url ?? "").trim(),
  )
  if (sinFoto.length === 0) return { success: true, data: [], pendientes: 0 }

  const lote = sinFoto.slice(0, LOTE)
  const cache = new Map<string, ImagenStock[]>()
  const salida: PropuestaFoto[] = []
  let errorBusqueda: string | undefined

  for (const a of lote) {
    const nombre = String(a.nombre || "")
    let q = consultaDe(nombre)
    if (q.length < 2) continue
    const clave = claveGrupoArticulo(nombre, a.categoria)
    let fotos = cache.get(clave)
    if (!fotos) {
      let r = await buscarImagenesStock(q)
      if (!r.success) {
        errorBusqueda = r.error
        break
      }
      // Sin resultados: se prueba con las dos primeras palabras (más genérico)
      if (!r.data?.length && q.split(" ").length > 2) {
        q = q.split(" ").slice(0, 2).join(" ")
        const r2 = await buscarImagenesStock(q)
        if (r2.success) r = r2
      }
      fotos = (r.data || []).slice(0, 4)
      cache.set(clave, fotos)
    }
    salida.push({ id: a.id, nombre, consulta: q, candidatas: fotos })
  }

  if (errorBusqueda && salida.length === 0) return { success: false, error: errorBusqueda }
  return { success: true, data: salida, pendientes: sinFoto.length }
}

export interface ResultadoLoteFotos {
  success: boolean
  error?: string
  asignados: number
  /** ids tratados en este lote que no se pudieron resolver (sin resultados o con error): no reintentar */
  omitidos: string[]
  /** artículos sin foto que quedan por tratar (sin contar los excluidos) */
  restantes: number
}

const LOTE_AUTO = 5

/**
 * Asigna automáticamente la primera foto de stock a artículos sin imagen.
 * Se llama en bucle desde la pantalla (lotes pequeños para no agotar el tiempo de la petición).
 * Los artículos con el mismo nombre reutilizan la misma foto.
 */
export async function asignarFotosLote(excluir: string[] = []): Promise<ResultadoLoteFotos> {
  const vacio = { asignados: 0, omitidos: [] as string[], restantes: 0 }
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error, ...vacio }

  const cat = await getArticulos()
  if (!cat.success || !Array.isArray(cat.data)) return { success: false, error: "No se pudo leer el catálogo", ...vacio }
  const fuera = new Set(excluir)
  const sinFoto = (cat.data as any[]).filter(
    (a) =>
      a.activo !== false &&
      !fuera.has(a.id) &&
      !(Array.isArray(a.imagenes) && a.imagenes.length > 0) &&
      !String(a.imagen_url ?? "").trim(),
  )
  if (sinFoto.length === 0) return { success: true, ...vacio }

  const { importarImagenStock } = await import("./upload-actions")
  const { updateArticulo } = await import("./articulos-actions")

  const lote = sinFoto.slice(0, LOTE_AUTO)
  const urlPorClave = new Map<string, string | null>()
  let asignados = 0
  const omitidos: string[] = []

  for (const a of lote) {
    const nombre = String(a.nombre || "")
    const q = consultaDe(nombre)
    const clave = claveGrupoArticulo(nombre, a.categoria)
    let url = urlPorClave.get(clave)
    if (url === undefined) {
      url = null
      if (q.length >= 2) {
        let r = await buscarImagenesStock(q)
        if (!r.success) return { success: false, error: r.error, asignados, omitidos, restantes: sinFoto.length - asignados - omitidos.length }
        if (!r.data?.length && q.split(" ").length > 2) {
          const r2 = await buscarImagenesStock(q.split(" ").slice(0, 2).join(" "))
          if (r2.success) r = r2
        }
        const primera = r.data?.[0]
        if (primera) {
          const imp = await importarImagenStock(primera.url)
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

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

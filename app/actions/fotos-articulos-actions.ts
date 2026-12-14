"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { getArticulos } from "./articulos-actions"
import type { ImagenStock } from "./upload-actions"
import { claveGrupoArticulo } from "@/lib/agrupar-articulos"
import { buscarFotosStock, consultasEnIngles, fotoCoincide, type FotoStock } from "@/lib/fotos-stock"

export interface PropuestaFoto {
  /** id del primer artículo del grupo (clave de la tarjeta) */
  id: string
  /** todos los artículos sin foto con este mismo nombre: la foto elegida se aplica a todos */
  ids: string[]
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
  /** Con IA: solo fotos confirmadas. Sin IA: las encontradas sin verificar. */
  fotos: FotoStock[]
  comprobado: boolean
  sinProveedores: boolean
}

/**
 * Busca fotos para un artículo probando varias consultas (inglés y español) y, si hay IA,
 * se queda SOLO con las que la IA confirma que muestran el objeto. Se detiene en la primera consulta con aciertos.
 */
async function buscarParaArticulo(a: any): Promise<Busqueda> {
  const nombre = String(a.nombre || "")
  const base = consultaDe(nombre)
  const consultas = [...(await consultasEnIngles(base, a.descripcion)), base].filter((q) => q && q.length >= 2)
  let sinProveedores = false
  let comprobadoAlgunaVez = false
  let primeraSinVerificar: { consulta: string; fotos: FotoStock[] } | null = null
  for (const q of consultas) {
    const r = await buscarFotosStock(q, 8)
    sinProveedores = r.sinProveedores
    if (!r.fotos.length) continue
    const v = await verificar(r.fotos, a)
    if (!v.comprobado) {
      // Sin IA (o falló la comprobación): se devuelve lo encontrado, sin garantías
      primeraSinVerificar = primeraSinVerificar || { consulta: q, fotos: r.fotos }
      break
    }
    comprobadoAlgunaVez = true
    if (v.confirmadas > 0) return { consulta: q, fotos: v.ordenadas.slice(0, v.confirmadas), comprobado: true, sinProveedores }
  }
  if (primeraSinVerificar) return { ...primeraSinVerificar, comprobado: false, sinProveedores }
  return { consulta: consultas[0] || base, fotos: [], comprobado: comprobadoAlgunaVez, sinProveedores }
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

  // Un solo bloque por nombre (p. ej. 111 sanitarios iguales = una tarjeta)
  const grupos = new Map<string, any[]>()
  for (const a of sinFoto) {
    const clave = claveGrupoArticulo(String(a.nombre || ""), a.categoria)
    const g = grupos.get(clave)
    g ? g.push(a) : grupos.set(clave, [a])
  }

  const salida: PropuestaFoto[] = []
  for (const miembros of Array.from(grupos.values()).slice(0, LOTE)) {
    const a = miembros[0]
    const b = await buscarParaArticulo(a)
    if (b.sinProveedores) {
      return { success: false, error: "No hay resultados y no hay ninguna clave de fotos configurada (PIXABAY_API_KEY o UNSPLASH_ACCESS_KEY)" }
    }
    salida.push({
      id: a.id,
      ids: miembros.map((m) => m.id),
      nombre: String(a.nombre || ""),
      consulta: b.consulta,
      candidatas: b.fotos.slice(0, 4),
    })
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

  // Se trata un grupo (mismo nombre) por vuelta y la foto se aplica a TODOS sus artículos
  const grupos = new Map<string, any[]>()
  for (const a of sinFoto) {
    const clave = claveGrupoArticulo(String(a.nombre || ""), a.categoria)
    const g = grupos.get(clave)
    g ? g.push(a) : grupos.set(clave, [a])
  }
  const lote = Array.from(grupos.values()).slice(0, LOTE_AUTO)
  let asignados = 0
  const omitidos: string[] = []
  let tratados = 0

  for (const miembros of lote) {
    const a = miembros[0]
    tratados += miembros.length
    let url: string | null = null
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
    // Con IA, b.fotos ya son solo las confirmadas. Sin IA: la primera encontrada.
    const elegida = b.fotos[0]
    if (elegida) {
      const imp = await importarImagenStock(elegida.url)
      if (imp.success && imp.url) url = imp.url
    }
    if (!url) {
      omitidos.push(...miembros.map((m) => m.id))
      continue
    }
    for (const m of miembros) {
      const res: any = await updateArticulo(m.id, { imagenes: [url] })
      res?.success ? asignados++ : omitidos.push(m.id)
    }
  }

  return { success: true, asignados, omitidos, restantes: Math.max(0, sinFoto.length - tratados) }
}

"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { generarJSON, iaConfigurada, IAError } from "@/lib/ai"
import { IDIOMAS_ARTICULOS } from "@/lib/idiomas-articulos"

const CODIGOS = IDIOMAS_ARTICULOS.map((i) => i.codigo as string)
const FALTA_TABLA = "Falta crear la tabla de traducciones: ejecuta scripts/71-traducciones-articulos.sql en Supabase."

export type ArticuloParaTraducir = {
  codigo: string
  nombre: string
  descripcion: string
  traducciones: Record<string, { nombre: string; descripcion: string }>
}

export type FilaTraduccion = { codigo: string; idioma: string; nombre?: string; descripcion?: string }

async function cargarTodo(admin: NonNullable<ReturnType<typeof createAdminClient>>) {
  const { data: arts, error } = await admin.from("articulos").select("codigo, nombre, descripcion").order("nombre")
  if (error) throw new Error(error.message)
  const { data: trads, error: e2 } = await admin.from("articulos_traducciones").select("articulo_codigo, idioma, nombre, descripcion")
  const sinTabla = !!e2
  const mapa = new Map<string, Record<string, { nombre: string; descripcion: string }>>()
  for (const t of trads || []) {
    const m = mapa.get(t.articulo_codigo) || {}
    m[t.idioma] = { nombre: t.nombre || "", descripcion: t.descripcion || "" }
    mapa.set(t.articulo_codigo, m)
  }
  const lista: ArticuloParaTraducir[] = (arts || [])
    .filter((a: any) => a.codigo)
    .map((a: any) => ({ codigo: a.codigo, nombre: a.nombre || "", descripcion: a.descripcion || "", traducciones: mapa.get(a.codigo) || {} }))
  return { lista, sinTabla }
}

export async function listarParaTraducir(): Promise<{ success: boolean; data?: ArticuloParaTraducir[]; aviso?: string; error?: string }> {
  const auth = await exigirModulo("articulos", "ver")
  if (!auth.ok) return { success: false, error: auth.error }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Base de datos no disponible" }
  try {
    const { lista, sinTabla } = await cargarTodo(admin)
    return { success: true, data: lista, aviso: sinTabla ? FALTA_TABLA : undefined }
  } catch (e: any) {
    return { success: false, error: e?.message || "No se pudieron cargar los artículos" }
  }
}

async function guardar(admin: NonNullable<ReturnType<typeof createAdminClient>>, filas: FilaTraduccion[]) {
  const registros = filas.map((f) => ({
    articulo_codigo: f.codigo,
    idioma: f.idioma,
    nombre: f.nombre?.trim() || null,
    descripcion: f.descripcion?.trim() || null,
    updated_at: new Date().toISOString(),
  }))
  for (let i = 0; i < registros.length; i += 200) {
    const { error } = await admin.from("articulos_traducciones").upsert(registros.slice(i, i + 200), { onConflict: "articulo_codigo,idioma" })
    if (error) {
      if (/articulos_traducciones/.test(error.message) && /(does not exist|schema cache|relation)/i.test(error.message)) throw new Error(FALTA_TABLA)
      throw new Error(error.message)
    }
  }
}

/** Importa las traducciones de un Excel/CSV. Empareja cada fila por el código del artículo. */
export async function importarTraducciones(filas: FilaTraduccion[]) {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  if (!Array.isArray(filas) || filas.length === 0) return { success: false, error: "El archivo no contiene traducciones" }
  if (filas.length > 6000) return { success: false, error: "Demasiadas filas en una sola importación" }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Base de datos no disponible" }
  try {
    const { data: arts, error } = await admin.from("articulos").select("codigo")
    if (error) return { success: false, error: error.message }
    const existentes = new Set((arts || []).map((a: any) => String(a.codigo)))
    const validas: FilaTraduccion[] = []
    const errores: { codigo: string; error: string }[] = []
    for (const f of filas) {
      const codigo = String(f.codigo || "").trim()
      if (!codigo) continue
      if (!CODIGOS.includes(f.idioma)) { errores.push({ codigo, error: `Idioma no válido (${f.idioma})` }); continue }
      if (!existentes.has(codigo)) { errores.push({ codigo, error: "No existe ningún artículo con ese código" }); continue }
      if (!f.nombre?.trim() && !f.descripcion?.trim()) continue
      validas.push({ ...f, codigo })
    }
    if (validas.length) await guardar(admin, validas)
    return { success: true, guardadas: validas.length, errores }
  } catch (e: any) {
    return { success: false, error: e?.message || "No se pudieron guardar las traducciones" }
  }
}

/** Traduce con IA un lote de artículos (máx. 20) a los idiomas elegidos. Solo rellena lo que falta salvo sobrescribir=true. */
export async function traducirLote(codigos: string[], idiomas: string[], sobrescribir = false) {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  if (!iaConfigurada()) return { success: false, error: "Falta la variable GEMINI_API_KEY en la app" }
  const langs = idiomas.filter((i) => CODIGOS.includes(i))
  if (!langs.length || !codigos.length) return { success: false, error: "Nada que traducir" }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Base de datos no disponible" }
  try {
    const { lista, sinTabla } = await cargarTodo(admin)
    if (sinTabla) return { success: false, error: FALTA_TABLA }
    const porCodigo = new Map(lista.map((a) => [a.codigo, a]))
    const trabajo: { codigo: string; nombre: string; descripcion: string; idiomas: string[] }[] = []
    for (const c of codigos.slice(0, 20)) {
      const a = porCodigo.get(c)
      if (!a || !a.nombre.trim()) continue
      const faltan = langs.filter((l) => sobrescribir || !a.traducciones[l]?.nombre)
      if (faltan.length) trabajo.push({ codigo: a.codigo, nombre: a.nombre, descripcion: a.descripcion, idiomas: faltan })
    }
    if (!trabajo.length) return { success: true, traducidos: 0 }

    const nombresIdioma = Object.fromEntries(IDIOMAS_ARTICULOS.map((i) => [i.codigo, i.nombre]))
    const res = await generarJSON<{ articulos: { codigo: string; traducciones: Record<string, { nombre?: string; descripcion?: string }> }[] }>({
      system:
        "Eres traductor profesional de catálogos de alquiler de mobiliario y material para eventos. Traduces del español con terminología natural del sector, sin inventar datos, conservando medidas, números, marcas y códigos tal cual. Si la descripción está vacía, devuélvela vacía. Responde solo JSON.",
      prompt:
        `Traduce estos artículos. Idiomas: ${langs.map((l) => `${l} (${nombresIdioma[l]})`).join(", ")}. Para cada artículo traduce solo los idiomas de su lista "idiomas".\n` +
        `Formato de respuesta: {"articulos":[{"codigo":"...","traducciones":{"en":{"nombre":"...","descripcion":"..."}}}]}\n\n` +
        JSON.stringify(trabajo),
      temperature: 0.2,
      timeoutMs: 50000,
    })

    const filas: FilaTraduccion[] = []
    for (const r of res.articulos || []) {
      const t = trabajo.find((x) => x.codigo === r.codigo)
      if (!t) continue
      for (const l of t.idiomas) {
        const v = r.traducciones?.[l]
        if (v?.nombre?.trim()) filas.push({ codigo: r.codigo, idioma: l, nombre: v.nombre, descripcion: v.descripcion || "" })
      }
    }
    if (filas.length) await guardar(admin, filas)
    return { success: true, traducidos: new Set(filas.map((f) => f.codigo)).size }
  } catch (e: any) {
    return { success: false, error: e instanceof IAError ? e.message : e?.message || "Error al traducir" }
  }
}

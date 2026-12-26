"use server"

import { revalidatePath } from "next/cache"
import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import type { ArticuloOrigen } from "@/lib/unificar-articulos"

const MAX = 500
const LOTE = 100

/** Artículos elegidos con sus unidades actuales, para proponer los números antes de unificar. */
export async function getArticulosParaUnificar(ids: string[]): Promise<{ success: boolean; error?: string; data: ArticuloOrigen[] }> {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error, data: [] }
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > MAX) return { success: false, error: `Elige entre 2 y ${MAX} artículos`, data: [] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] }

  const filas: any[] = []
  for (let i = 0; i < ids.length; i += LOTE) {
    const { data, error } = await supabase
      .from("articulos")
      .select("id, codigo, nombre, stock_total, cantidad_total, entidades_articulos(id, codigo_unico, estado)")
      .in("id", ids.slice(i, i + LOTE))
    if (error) return { success: false, error: "No se pudieron cargar los artículos", data: [] }
    filas.push(...(data || []))
  }
  const orden = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true })
  return {
    success: true,
    data: filas
      .map((a) => ({
        id: a.id,
        codigo: a.codigo || "",
        nombre: a.nombre || "",
        stock: Number(a.stock_total ?? a.cantidad_total ?? 0),
        unidades: (a.entidades_articulos || [])
          .map((e: any) => ({ id: e.id, codigo: e.codigo_unico, estado: e.estado || "" }))
          .sort((x: any, y: any) => orden(x.codigo, y.codigo)),
      }))
      .sort((a, b) => orden(a.nombre, b.nombre) || orden(a.codigo, b.codigo)),
  }
}

export async function unificarArticulos(p: {
  destino: string
  nombre: string
  codigo: string
  unidades: { articulo_id: string; entidad_id: string | null; codigo: string }[]
}): Promise<{ success: boolean; error?: string; total?: number }> {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  const nombre = String(p?.nombre || "").trim()
  const codigo = String(p?.codigo || "").trim()
  if (!nombre || !codigo) return { success: false, error: "Pon el nombre y la referencia del conjunto" }
  if (nombre.length > 200 || codigo.length > 50 || p.unidades.some((u) => String(u.codigo).trim().length > 50))
    return { success: false, error: "Máximo 200 letras en el nombre y 50 en cada referencia" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  const { data, error } = await supabase.rpc("unificar_articulos", {
    p_destino: p.destino,
    p_nombre: nombre,
    p_codigo: codigo,
    p_unidades: p.unidades.map(({ articulo_id, entidad_id, codigo }) => ({ articulo_id, entidad_id, codigo })),
  })
  if (error) {
    const m = String(error.message || "")
    console.error("[unificarArticulos]", error.code, m)
    if (error.code === "PGRST202" || /could not find the function/i.test(m))
      return { success: false, error: "Falta preparar la base de datos: ejecuta scripts/78-unificar-articulos.sql en Supabase." }
    if (error.code === "23505") return { success: false, error: "Alguna referencia ya la usa otro artículo o unidad. No se ha cambiado nada." }
    return { success: false, error: m.startsWith("UNIFICAR: ") ? m.slice(10) : "No se pudo unificar. No se ha cambiado nada." }
  }
  revalidatePath("/articulos")
  return { success: true, total: Number(data) }
}

/** Artículos que tienen una unidad con ese número, para poder buscar «31 01» y llegar al conjunto. */
export async function buscarArticulosPorUnidad(q: string): Promise<string[]> {
  const auth = await exigirModulo("articulos", "ver")
  const texto = String(q || "").trim().slice(0, 50).replace(/[\\%_]/g, "\\$&")
  if (!auth.ok || !texto) return []
  const supabase = createAdminClient()
  if (!supabase) return []
  const { data } = await supabase.from("entidades_articulos").select("articulo_id").ilike("codigo_unico", `%${texto}%`).limit(500)
  return [...new Set((data || []).map((e: any) => e.articulo_id as string))]
}

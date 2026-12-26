"use server"

import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { tarifaArticulo } from "@/lib/importes"
import { exigirModulo } from "@/lib/auth-helpers"
import { revalidatePath } from "next/cache"

export type EstadoUnidad = "disponible" | "alquilado" | "mantenimiento" | "dañado"

export interface UnidadArticulo {
  id: string
  codigo_unico: string
  estado: EstadoUnidad | string
  ubicacion: string | null
  notas: string | null
}

const ESTADOS_VALIDOS = ["disponible", "alquilado", "mantenimiento", "dañado"]

/** Ordena códigos por su parte numérica final (SILLA-2 antes que SILLA-10). */
function ordenNatural(a: string, b: string) {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" })
}

/** Unidades individuales (con su número) de un artículo-bloque. */
export async function getUnidadesArticulo(articuloId: string) {
  const auth = await exigirModulo(["articulos", "reservas", "pedidos"], "ver")
  if (!auth.ok) return { success: false as const, error: auth.error, data: [] as UnidadArticulo[] }
  if (!shouldUseSupabase()) return { success: true as const, data: [] as UnidadArticulo[] }
  const admin = createAdminClient()
  if (!admin) return { success: false as const, error: "Supabase no configurado", data: [] as UnidadArticulo[] }

  const { data, error } = await admin
    .from("entidades_articulos")
    .select("id, codigo_unico, estado, ubicacion, notas")
    .eq("articulo_id", articuloId)
  if (error) return { success: false as const, error: error.message, data: [] as UnidadArticulo[] }
  const unidades = ((data || []) as UnidadArticulo[]).sort((a, b) => ordenNatural(a.codigo_unico, b.codigo_unico))
  return { success: true as const, data: unidades }
}

/** Cambia el estado de una o varias unidades del bloque. */
export async function cambiarEstadoUnidades(ids: string[], estado: string) {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  if (!ESTADOS_VALIDOS.includes(estado)) return { success: false, error: "Estado no válido" }
  if (!Array.isArray(ids) || ids.length === 0) return { success: false, error: "Sin unidades seleccionadas" }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Supabase no configurado" }

  const { error } = await admin.from("entidades_articulos").update({ estado }).in("id", ids)
  if (error) return { success: false, error: error.message }
  revalidatePath("/articulos")
  return { success: true }
}

/** Cambia precio y/o familia de todo el bloque (la fila del artículo). */
export async function actualizarBloque(articuloId: string, cambios: { precio_dia?: number; categoria?: string }) {
  const auth = await exigirModulo("articulos", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  const update: Record<string, unknown> = {}
  if (cambios.precio_dia !== undefined) {
    if (!Number.isFinite(cambios.precio_dia) || cambios.precio_dia < 0) return { success: false, error: "Precio no válido" }
    update.precio_dia = cambios.precio_dia
  }
  if (cambios.categoria !== undefined) update.categoria = cambios.categoria
  if (Object.keys(update).length === 0) return { success: true }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Supabase no configurado" }

  if (update.precio_dia !== undefined) {
    // El precio del bloque es el de la tarifa principal: se cambia también en la lista de tarifas
    const { data } = await admin.from("articulos").select("precio_dia, precios").eq("id", articuloId).maybeSingle()
    const precios = data?.precios
    if (precios && typeof precios === "object") {
      const { tipo_facturacion: t } = tarifaArticulo(data)
      update.precios = { ...precios, [t]: { activo: true, ...precios[t], valor: update.precio_dia } }
    }
  }

  const { error } = await admin.from("articulos").update(update).eq("id", articuloId)
  if (error) return { success: false, error: error.message }
  revalidatePath("/articulos")
  revalidatePath(`/articulos/${articuloId}`)
  return { success: true }
}

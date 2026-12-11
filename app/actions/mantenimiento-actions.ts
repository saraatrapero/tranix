"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { msgTabla } from "@/lib/modulos-extra"
import { revalidatePath } from "next/cache"

const num = (v: any) => {
  const n = Number(String(v ?? "").replace(",", "."))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

/** Unidades físicas de todos los artículos (para elegir cuál va a mantenimiento) */
export async function getUnidadesMantenimiento() {
  const __auth = await exigirModulo("inventario", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] as any[] }
  const { data, error } = await supabase
    .from("entidades_articulos")
    .select("id, codigo_unico, estado, articulo_id, articulos(nombre)")
    .order("codigo_unico")
    .limit(3000)
  if (error) return { success: false, error: "No se pudieron cargar las unidades", data: [] as any[] }
  return {
    success: true,
    data: (data || []).map((e: any) => ({
      id: e.id,
      codigo: e.codigo_unico,
      estado: e.estado,
      articulo_id: e.articulo_id,
      articulo: (Array.isArray(e.articulos) ? e.articulos[0] : e.articulos)?.nombre || "Artículo",
    })),
  }
}

export async function getMantenimientos() {
  const __auth = await exigirModulo("inventario", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] as any[] }
  const { data, error } = await supabase.from("mantenimientos").select("*").order("created_at", { ascending: false }).limit(1000)
  if (error) return { success: false, error: msgTabla(error) || "No se pudieron cargar los mantenimientos", data: [] as any[] }
  return { success: true, data: data || [] }
}

/** Manda una unidad a mantenimiento: deja de estar disponible hasta que se finalice. */
export async function crearMantenimiento(d: {
  entidad_id: string
  tipo: string
  fecha_fin_prevista?: string
  coste?: number
  notas?: string
}) {
  const __auth = await exigirModulo("inventario", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data: ent } = await supabase.from("entidades_articulos").select("id, codigo_unico, articulo_id, articulos(nombre)").eq("id", d.entidad_id).single()
  if (!ent) return { success: false, error: "No se encontró la unidad" }
  const a: any = Array.isArray((ent as any).articulos) ? (ent as any).articulos[0] : (ent as any).articulos
  const { error } = await supabase.from("mantenimientos").insert([
    {
      articulo_id: (ent as any).articulo_id,
      entidad_id: d.entidad_id,
      articulo_nombre: a?.nombre || null,
      codigo: (ent as any).codigo_unico,
      tipo: ["revision", "reparacion", "limpieza"].includes(d.tipo) ? d.tipo : "revision",
      fecha_fin_prevista: d.fecha_fin_prevista || null,
      coste: num(d.coste),
      notas: d.notas || null,
    },
  ])
  if (error) return { success: false, error: msgTabla(error) || "No se pudo registrar el mantenimiento" }
  await supabase.from("entidades_articulos").update({ estado: "mantenimiento" }).eq("id", d.entidad_id)
  revalidatePath("/mantenimiento")
  revalidatePath("/disponibilidad")
  return { success: true }
}

/** Finaliza el mantenimiento: la unidad vuelve a estar disponible (si no tiene otro en curso). */
export async function finalizarMantenimiento(id: string, coste?: number) {
  const __auth = await exigirModulo("inventario", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data: m } = await supabase.from("mantenimientos").select("entidad_id").eq("id", id).single()
  const upd: any = { estado: "finalizado", fecha_fin_real: new Date().toISOString().slice(0, 10) }
  if (coste !== undefined) upd.coste = num(coste)
  const { error } = await supabase.from("mantenimientos").update(upd).eq("id", id)
  if (error) return { success: false, error: "No se pudo finalizar" }
  const entidadId = (m as any)?.entidad_id
  if (entidadId) {
    const { data: otros } = await supabase.from("mantenimientos").select("id").eq("entidad_id", entidadId).eq("estado", "en_curso").limit(1)
    if (!otros?.length) await supabase.from("entidades_articulos").update({ estado: "disponible" }).eq("id", entidadId)
  }
  revalidatePath("/mantenimiento")
  revalidatePath("/disponibilidad")
  return { success: true }
}

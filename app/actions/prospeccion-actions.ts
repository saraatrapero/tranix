"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"

const MSG_TABLA = "Falta crear las tablas de Prospección: ejecuta scripts/72-prospeccion.sql en Supabase."
const faltaTabla = (e: any) => e?.code === "42P01" || /does not exist|schema cache|Could not find the table/i.test(String(e?.message || ""))
const TIPOS = new Set(["evento", "organizacion"])

/** Marcas de «contactado» guardadas en Supabase */
export async function getContactosProspeccion() {
  const auth = await exigirModulo("clientes", "ver")
  if (!auth.ok) return { success: false, error: auth.error, data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] as any[] }
  const { data, error } = await supabase.from("prospeccion_contactos").select("tipo, ref_id, contactado, usuario")
  if (error) return { success: false, error: faltaTabla(error) ? MSG_TABLA : "No se pudieron cargar los contactos", data: [] as any[] }
  return { success: true, data: data || [] }
}

export async function marcarContactados(items: { tipo: string; ref_id: string }[]) {
  const auth = await exigirModulo("clientes", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const filas = (items || [])
    .filter((i) => TIPOS.has(i?.tipo) && typeof i?.ref_id === "string" && i.ref_id.length > 0 && i.ref_id.length < 200)
    .map((i) => ({ tipo: i.tipo, ref_id: i.ref_id, usuario: (auth.usuario as any)?.nombre || (auth.usuario as any)?.email || null }))
  if (!filas.length) return { success: true }
  const { error } = await supabase.from("prospeccion_contactos").upsert(filas, { onConflict: "tipo,ref_id" })
  if (error) return { success: false, error: faltaTabla(error) ? MSG_TABLA : "No se pudieron marcar como contactados" }
  return { success: true }
}

export async function desmarcarContactado(tipo: string, ref_id: string) {
  const auth = await exigirModulo("clientes", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  if (!TIPOS.has(tipo)) return { success: false, error: "Tipo no válido" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("prospeccion_contactos").delete().eq("tipo", tipo).eq("ref_id", ref_id)
  if (error) return { success: false, error: faltaTabla(error) ? MSG_TABLA : "No se pudo desmarcar" }
  return { success: true }
}

export async function getPlantillaProspeccion() {
  const auth = await exigirModulo("clientes", "ver")
  if (!auth.ok) return { success: false, data: null }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, data: null }
  const { data } = await supabase.from("prospeccion_plantilla").select("asunto, cuerpo").eq("id", 1).maybeSingle()
  return { success: true, data: data || null }
}

export async function guardarPlantillaProspeccion(asunto: string, cuerpo: string) {
  const auth = await exigirModulo("clientes", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase
    .from("prospeccion_plantilla")
    .upsert({ id: 1, asunto: String(asunto || "").slice(0, 500), cuerpo: String(cuerpo || "").slice(0, 10000), updated_at: new Date().toISOString() })
  if (error) return { success: false, error: faltaTabla(error) ? MSG_TABLA : "No se pudo guardar la plantilla" }
  return { success: true }
}

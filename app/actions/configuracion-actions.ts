import { createServerClient } from "@/lib/supabase/server"

export async function getDepartamentos() {
  const supabase = createServerClient()
  const { data, error } = await supabase.from("departamentos").select("*").order("nombre")
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function createDepartamento(nombre: string) {
  const supabase = createServerClient()
  const { data, error } = await supabase.from("departamentos").insert({ nombre }).select("*").single()
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function updateDepartamento(id: string, nombre: string, activo: boolean) {
  const supabase = createServerClient()
  const { data, error } = await supabase.from("departamentos").update({ nombre, activo }).eq("id", id).select("*").single()
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function deleteDepartamento(id: string) {
  const supabase = createServerClient()
  const { error } = await supabase.from("departamentos").delete().eq("id", id)
  if (error) return { success: false, error: error.message }
  return { success: true }
}

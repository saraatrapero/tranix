"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { asegurarSesion, asegurarModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

// ========== DEPARTAMENTOS ==========
export async function getDepartamentos() {
  await asegurarSesion()

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("departamentos").select("*").order("nombre")
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function createDepartamento(nombre: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("departamentos").insert({ nombre }).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function updateDepartamento(id: string, nombre: string, activo: boolean) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("departamentos").update({ nombre, activo }).eq("id", id).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function deleteDepartamento(id: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("departamentos").delete().eq("id", id)
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true }
}

// ========== CATEGORÍAS ==========
export async function getCategorias() {
  await asegurarSesion()

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("categorias_articulos").select("*").order("nombre")
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function createCategoria(nombre: string, valor: string) {
  await asegurarModulo("configuracion", "editar")

  try {
    const supabase = createAdminClient()
    if (!supabase) return { success: false, error: "Supabase no configurado" }
    
    logger.log("[createCategoria] Creando categoría:", { nombre, valor })
    const { data, error } = await supabase
      .from("categorias_articulos")
      .insert({ nombre, valor, activo: true })
      .select("*")
      .single()
    
    if (error) {
      registrarErrorServidor("[createCategoria] Error:", error)
      return { success: false, error: error.message }
    }
    
    logger.log("[createCategoria] Categoría creada exitosamente:", data)
    revalidatePath("/configuracion")
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[createCategoria] Exception:", error)
    return { success: false, error: error.message || "Error desconocido" }
  }
}

export async function updateCategoria(id: string, nombre: string, valor: string, activo: boolean) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("categorias_articulos").update({ nombre, valor, activo }).eq("id", id).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function deleteCategoria(id: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("categorias_articulos").delete().eq("id", id)
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true }
}

// ========== TIPOS DE TRANSPORTE ==========
export async function getTiposTransporte() {
  await asegurarSesion()

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("tipos_transporte").select("*").order("nombre")
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function createTipoTransporte(nombre: string, valor: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("tipos_transporte").insert({ nombre, valor }).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function updateTipoTransporte(id: string, nombre: string, valor: string, activo: boolean) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("tipos_transporte").update({ nombre, valor, activo }).eq("id", id).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function deleteTipoTransporte(id: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("tipos_transporte").delete().eq("id", id)
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true }
}

// ========== ESTADOS DE PEDIDO ==========
export async function getEstadosPedido() {
  await asegurarSesion()

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("estados_pedido").select("*").order("orden")
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function createEstadoPedido(nombre: string, valor: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("estados_pedido").insert({ nombre, valor }).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function updateEstadoPedido(id: string, nombre: string, valor: string, activo: boolean) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("estados_pedido").update({ nombre, valor, activo }).eq("id", id).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function deleteEstadoPedido(id: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("estados_pedido").delete().eq("id", id)
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true }
}

// ========== TIPOS DE ALBARÁN ==========
export async function getTiposAlbaran() {
  await asegurarSesion()

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("tipos_albaran").select("*").order("nombre")
  if (error) return { success: false, error: error.message }
  return { success: true, data }
}

export async function createTipoAlbaran(nombre: string, valor: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("tipos_albaran").insert({ nombre, valor }).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function updateTipoAlbaran(id: string, nombre: string, valor: string, activo: boolean) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data, error } = await supabase.from("tipos_albaran").update({ nombre, valor, activo }).eq("id", id).select("*").single()
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true, data }
}

export async function deleteTipoAlbaran(id: string) {
  await asegurarModulo("configuracion", "editar")

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase.from("tipos_albaran").delete().eq("id", id)
  if (error) return { success: false, error: error.message }
  revalidatePath("/configuracion")
  return { success: true }
}

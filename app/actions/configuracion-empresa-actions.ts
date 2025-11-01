"use server"

import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

export interface ConfiguracionEmpresa {
  id?: string
  nombre_empresa: string
  logo_url?: string | null
  nif?: string | null
  direccion?: string | null
  telefono?: string | null
  email?: string | null
  web?: string | null
}

// Datos mock
const mockConfig: ConfiguracionEmpresa = {
  id: "mock-config-id",
  nombre_empresa: "Mi Empresa Demo",
  logo_url: null,
  nif: "B12345678",
  direccion: "Calle Ejemplo 123, 28001 Madrid",
  telefono: "+34 600 000 000",
  email: "info@miempresa.com",
  web: "www.miempresa.com"
}

export async function getConfiguracionEmpresa() {
  if (!shouldUseSupabase()) {
    return { success: true, data: mockConfig }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: true, data: mockConfig }
  }

  try {
    const { data, error } = await supabase
      .from("configuracion_empresa")
      .select("*")
      .limit(1)
      .single()

    if (error) {
      console.error("[ConfigEmpresa] Error al obtener configuración:", error)
      return { success: true, data: mockConfig }
    }

    return { success: true, data: data as ConfiguracionEmpresa }
  } catch (error) {
    console.error("[ConfigEmpresa] Error:", error)
    return { success: true, data: mockConfig }
  }
}

export async function updateConfiguracionEmpresa(config: Partial<ConfiguracionEmpresa>) {
  if (!shouldUseSupabase()) {
    Object.assign(mockConfig, config)
    return { success: true, data: mockConfig }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener el ID de la configuración actual
    const { data: current } = await supabase
      .from("configuracion_empresa")
      .select("id")
      .limit(1)
      .single()

    if (!current) {
      // Crear nueva configuración
      const { data, error } = await supabase
        .from("configuracion_empresa")
        .insert([config])
        .select()
        .single()

      if (error) throw error
      
      revalidatePath("/configuracion")
      revalidatePath("/")
      return { success: true, data: data as ConfiguracionEmpresa }
    }

    // Actualizar existente
    const { data, error } = await supabase
      .from("configuracion_empresa")
      .update(config)
      .eq("id", current.id)
      .select()
      .single()

    if (error) throw error

    revalidatePath("/configuracion")
    revalidatePath("/")
    return { success: true, data: data as ConfiguracionEmpresa }
  } catch (error: any) {
    console.error("[ConfigEmpresa] Error al actualizar:", error)
    return { success: false, error: error.message }
  }
}

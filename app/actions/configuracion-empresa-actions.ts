"use server"

import { asegurarModulo } from "@/lib/auth-helpers"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { logger } from "@/lib/logger"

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
      .maybeSingle()

    if (error) {
      // Extraer propiedades del error de forma segura sin acceder a propiedades que puedan lanzar JSON.parse
      try {
        const errorMsg = error.message || 'Error desconocido'
        const errorCode = (error as any).code
        logger.error("[ConfigEmpresa] Error al obtener configuración:", `Code: ${errorCode || 'N/A'}, Message: ${errorMsg}`)
      } catch (logError) {
        logger.error("[ConfigEmpresa] Error al obtener configuración (sin detalles)")
      }
      return { success: true, data: mockConfig }
    }

    // Si no hay datos, devolver mock
    if (!data) {
      logger.log("[ConfigEmpresa] No se encontró configuración, usando mock")
      return { success: true, data: mockConfig }
    }

    return { success: true, data: data as ConfiguracionEmpresa }
  } catch (error: any) {
    // Capturar cualquier error sin intentar acceder a sus propiedades
    try {
      const errorMsg = error?.message || 'Error desconocido'
      logger.error("[ConfigEmpresa] Error al obtener configuración:", errorMsg)
    } catch (logError) {
      logger.error("[ConfigEmpresa] Error al obtener configuración (captura genérica)")
    }
    
    // En caso de cualquier error (incluido NetworkError), devolver mock
    return { success: true, data: mockConfig }
  }
}

export async function updateConfiguracionEmpresa(config: Partial<ConfiguracionEmpresa>) {
  await asegurarModulo("configuracion", "editar")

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
    const { data: current, error: selectError } = await supabase
      .from("configuracion_empresa")
      .select("id")
      .limit(1)
      .maybeSingle()

    if (selectError) {
      const errorMsg = selectError.message || String(selectError)
      logger.error("[ConfigEmpresa] Error al buscar config:", errorMsg)
      throw selectError
    }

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
    const errorMsg = error?.message || String(error)
    logger.error("[ConfigEmpresa] Error al actualizar:", `Tipo: ${error?.name || 'N/A'}, Mensaje: ${errorMsg}`)
    return { success: false, error: errorMsg }
  }
}

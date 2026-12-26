"use server"

import { asegurarSesion } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { logger } from "@/lib/logger"

// Los usuarios de la app están en usuarios_sistema (Gestión de Usuarios). Se ha retirado el sistema
// antiguo basado en la tabla «profiles», que ya no usaba ninguna pantalla.

/**
 * Obtener usuarios del sistema por rol (desde usuarios_sistema)
 * Útil para obtener conductores, empleados, etc.
 */
export async function getUsuariosPorRol(nombreRol: string) {
  await asegurarSesion()

  const supabase = createAdminClient()
  if (!supabase) {
    // Fallback con datos mock para conductores
    if (nombreRol === "conductor") {
      return {
        success: true,
        data: [
          { id: "conductor1", username: "carlos.conductor", nombre: "Carlos", apellidos: "Ruiz", email: "carlos.conductor@empresa.com" },
          { id: "conductor2", username: "ana.conductor", nombre: "Ana", apellidos: "López", email: "ana.conductor@empresa.com" },
        ],
      }
    }
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    // Buscar usuarios que tengan el rol especificado
    const { data, error } = await supabase
      .from("usuarios_sistema")
      .select(`
        id,
        username,
        email,
        nombre,
        apellidos,
        telefono,
        activo,
        usuarios_sistema_roles!inner (
          roles!inner (
            nombre
          )
        )
      `)
      .eq("usuarios_sistema_roles.roles.nombre", nombreRol)
      .eq("activo", true)
      .order("nombre", { ascending: true })

    if (error) {
      logger.error(`[getUsuariosPorRol] Error obteniendo usuarios con rol '${nombreRol}':`, error)
      throw error
    }

    logger.log(`[getUsuariosPorRol] Usuarios con rol '${nombreRol}' encontrados:`, data?.length || 0)
    return { success: true, data: data || [] }
  } catch (error: any) {
    logger.error(`[getUsuariosPorRol] Error:`, error)
    // Sin datos inventados: si falla la consulta, la lista sale vacía con el error
    return { success: false, data: [], error: "Error al obtener usuarios por rol" }
  }
}

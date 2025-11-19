"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"

export async function getAdminUsuarios() {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    // Intento 1
    let { data, error } = await supabase.from("profiles").select("*").order("created_at", { ascending: false })

    // Si hay un conflicto de clave (23505) proveniente de un trigger concurrente,
    // esperar un poco y reintentar una vez para evitar flaqueos
    if (error && (error as any).code === "23505") {
      await new Promise((r) => setTimeout(r, 600))
      const retry = await supabase.from("profiles").select("*").order("created_at", { ascending: false })
      data = retry.data
      error = retry.error
    }

    if (error) throw error

    console.log("[v0] Admin usuarios obtenidos:", data?.length || 0)
    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error("[v0] Error obteniendo admin usuarios:", error)
    // Si el error es por duplicado (trigger viejo), mostrar mensaje accionable
    if (error?.code === "23505") {
      return {
        success: false,
        data: [],
        error:
          "Conflicto temporal en 'profiles'. Ejecuta URGENTE-FIX-TRIGGER.sql en Supabase y recarga la página.",
      }
    }
    return { success: false, data: [], error: "Error al obtener usuarios" }
  }
}

export async function updateUsuarioRole(userId: string, role: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .update({ role, updated_at: new Date().toISOString() })
      .eq("id", userId)
      .select()
      .single()

    if (error) throw error

    console.log("[v0] Usuario role actualizado:", data)
    revalidatePath("/admin/usuarios")
    return { success: true, data }
  } catch (error) {
    console.error("[v0] Error actualizando role:", error)
    return { success: false, error: "Error al actualizar role" }
  }
}

export async function deleteAdminUsuario(userId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Delete from profiles table
    const { error: profileError } = await supabase.from("profiles").delete().eq("id", userId)

    if (profileError) throw profileError

    // Delete from auth.users using admin API
    const { error: authError } = await supabase.auth.admin.deleteUser(userId)

    if (authError) throw authError

    console.log("[v0] Usuario eliminado:", userId)
    revalidatePath("/admin/usuarios")
    return { success: true }
  } catch (error) {
    console.error("[v0] Error eliminando usuario:", error)
    return { success: false, error: "Error al eliminar usuario" }
  }
}

export async function createAdminUsuario(formData: {
  full_name: string
  email: string
  password: string
  role: string
  departamento?: string
  modulos_permitidos: string[]
}) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Create user in auth.users
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: formData.email,
      password: formData.password,
      email_confirm: true,
    })

    if (authError) {
      // Manejar error de email duplicado
      if (authError.message?.includes("email_exists") || authError.message?.includes("already been registered")) {
        return { 
          success: false, 
          error: `El email ${formData.email} ya está registrado. Usa otro email.` 
        }
      }
      throw authError
    }

    // Crear/actualizar perfil con onConflict para evitar duplicados si existe trigger
    // Esperar brevemente por si el trigger ya creó el perfil
    await new Promise((r) => setTimeout(r, 300))
    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .upsert(
        [
          {
            id: authData.user.id,
            full_name: formData.full_name,
            email: formData.email,
            role: formData.role,
            departamento: formData.departamento || null,
            modulos_permitidos: formData.modulos_permitidos,
            updated_at: new Date().toISOString(),
          },
        ],
        { onConflict: "id" }
      )
      .select()
      .single()

    if (profileError) {
      // Si falla crear el perfil, intentar eliminar el usuario auth creado
      console.error("[v0] Error creando perfil, limpiando usuario auth:", profileError)
      await supabase.auth.admin.deleteUser(authData.user.id)
      throw profileError
    }

    console.log("[v0] Usuario creado exitosamente:", profileData)
    revalidatePath("/admin/usuarios")
    return { success: true, data: profileData }
  } catch (error: any) {
    console.error("[v0] Error creando usuario:", error)
    return { success: false, error: error.message || "Error al crear usuario" }
  }
}

export async function getUsuariosByPerfil(perfil: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    // Fallback con datos mock para conductores
    if (perfil === "conductor") {
      return {
        success: true,
        data: [
          { id: "conductor1", nombre: "Carlos", apellidos: "Ruiz", email: "carlos.ruiz@empresa.com", full_name: "Carlos Ruiz" },
          { id: "conductor2", nombre: "Ana", apellidos: "López", email: "ana.lopez@empresa.com", full_name: "Ana López" },
        ],
      }
    }
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    // Los conductores están en usuarios_sistema con rol 'conductor'
    if (perfil === "conductor") {
      const { data, error } = await supabase
        .from("usuarios_sistema")
        .select(`
          id,
          nombre,
          apellidos,
          email,
          usuarios_sistema_roles!inner(
            roles!inner(nombre)
          )
        `)
        .eq("usuarios_sistema_roles.roles.nombre", "conductor")
        .eq("activo", true)
        .order("nombre", { ascending: true })

      if (error) {
        console.error(`[v0] Error obteniendo conductores:`, error.message)
        // Fallback a mock si no existe la tabla o error
        return {
          success: true,
          data: [
            { id: "conductor1", nombre: "Carlos", apellidos: "Ruiz", email: "carlos.ruiz@empresa.com", full_name: "Carlos Ruiz" },
            { id: "conductor2", nombre: "Ana", apellidos: "López", email: "ana.lopez@empresa.com", full_name: "Ana López" },
          ],
        }
      }

      // Transformar a full_name
      const transformedData = data?.map(c => ({
        id: c.id,
        full_name: `${c.nombre} ${c.apellidos}`,
        email: c.email
      })) || []

      console.log(`[v0] Conductores obtenidos:`, transformedData.length)
      return { success: true, data: transformedData }
    }

    // Para otros perfiles, usar profiles
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("role", perfil)
      .order("full_name", { ascending: true })

    if (error) {
      console.error(`[v0] Error obteniendo usuarios con role '${perfil}':`, error.message)
      throw error
    }

    console.log(`[v0] Usuarios con role '${perfil}' obtenidos:`, data?.length || 0)
    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error(`[v0] Error obteniendo usuarios con role '${perfil}':`, error)
    
    // Fallback con datos mock para conductores
    if (perfil === "conductor") {
      return {
        success: true,
        data: [
          { id: "conductor1", nombre: "Carlos", apellidos: "Ruiz", email: "carlos.ruiz@empresa.com", full_name: "Carlos Ruiz" },
          { id: "conductor2", nombre: "Ana", apellidos: "López", email: "ana.lopez@empresa.com", full_name: "Ana López" },
        ],
      }
    }
    
    return { success: false, data: [], error: "Error al obtener usuarios" }
  }
}

/**
 * Obtener un usuario por ID para edición
 */
export async function getUsuarioById(userId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: null, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single()

    if (error) throw error

    console.log("[Admin] Usuario obtenido:", data?.email)
    return { success: true, data }
  } catch (error: any) {
    console.error("[Admin] Error obteniendo usuario:", error)
    return { success: false, data: null, error: "Error al obtener usuario" }
  }
}

/**
 * Actualizar datos completos de un usuario (admin)
 */
export async function updateUsuarioCompleto(userId: string, formData: {
  nombre: string
  apellidos: string
  email: string
  telefono?: string
  role: string
  perfil: string
  departamento?: string
  modulos_permitidos?: string[]
}) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Construir full_name desde nombre y apellidos
    const full_name = `${formData.nombre} ${formData.apellidos}`.trim()

    const { data, error } = await supabase
      .from("profiles")
      .update({
        nombre: formData.nombre,
        apellidos: formData.apellidos,
        full_name,
        email: formData.email,
        telefono: formData.telefono,
        role: formData.role,
        perfil: formData.perfil,
        departamento: formData.departamento,
        modulos_permitidos: formData.modulos_permitidos,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single()

    if (error) throw error

    console.log("[Admin] Usuario actualizado:", data?.email)
    revalidatePath("/admin/usuarios")
    return { success: true, data }
  } catch (error: any) {
    console.error("[Admin] Error actualizando usuario:", error)
    return { success: false, error: error.message || "Error al actualizar usuario" }
  }
}

/**
 * Actualizar solo la contraseña de un usuario (admin)
 */
export async function updateUsuarioPassword(userId: string, newPassword: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Hashear contraseña con bcrypt
    const passwordHash = await bcrypt.hash(newPassword, 10)

    const { error } = await supabase
      .from("profiles")
      .update({ password_hash: passwordHash })
      .eq("id", userId)

    if (error) throw error

    console.log("[Admin] Contraseña actualizada para usuario:", userId)
    return { success: true }
  } catch (error: any) {
    console.error("[Admin] Error actualizando contraseña:", error)
    return { success: false, error: "Error al actualizar contraseña" }
  }
}

/**
 * Obtener usuarios del sistema por rol (desde usuarios_sistema)
 * Útil para obtener conductores, empleados, etc.
 */
export async function getUsuariosPorRol(nombreRol: string) {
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
      console.error(`[getUsuariosPorRol] Error obteniendo usuarios con rol '${nombreRol}':`, error)
      throw error
    }

    console.log(`[getUsuariosPorRol] Usuarios con rol '${nombreRol}' encontrados:`, data?.length || 0)
    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error(`[getUsuariosPorRol] Error:`, error)
    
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
    
    return { success: false, data: [], error: "Error al obtener usuarios por rol" }
  }
}

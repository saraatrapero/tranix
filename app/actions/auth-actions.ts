"use server"

import { createServerClient } from "@/lib/supabase/server"

export async function getCurrentUser() {
  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, data: null, error: "Supabase no configurado" }
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, data: null, error: "No autenticado" }
    }

    // Obtener el perfil del usuario con su rol
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, email, nombre, apellidos, role, departamento_id")
      .eq("id", user.id)
      .single()

    if (profileError || !profile) {
      return { success: false, data: null, error: "Perfil no encontrado" }
    }

    return {
      success: true,
      data: {
        ...profile,
        email: user.email || profile.email,
      },
    }
  } catch (error) {
    console.error("[Auth] Error obteniendo usuario:", error)
    return { success: false, data: null, error: "Error al obtener usuario" }
  }
}

export async function checkUserRole(allowedRoles: string[]) {
  const userResult = await getCurrentUser()

  if (!userResult.success || !userResult.data) {
    return { success: false, hasAccess: false, error: "Usuario no autenticado" }
  }

  const hasAccess = allowedRoles.includes(userResult.data.role)

  return {
    success: true,
    hasAccess,
    role: userResult.data.role,
    user: userResult.data,
  }
}

export async function signOut() {
  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { error } = await supabase.auth.signOut()
    if (error) throw error

    return { success: true }
  } catch (error) {
    console.error("[Auth] Error cerrando sesión:", error)
    return { success: false, error: "Error al cerrar sesión" }
  }
}

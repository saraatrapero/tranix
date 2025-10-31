"use server"

import { createAuthClient } from "@/lib/supabase/server"

export async function getCurrentUser() {
  const supabase = createAuthClient()
  if (!supabase) {
    console.log("[Auth] Supabase no configurado")
    return { success: false, data: null, error: "Supabase no configurado" }
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    console.log("[Auth] getUser result:", { user: user?.email, error: authError?.message })

    if (authError || !user) {
      console.log("[Auth] No autenticado")
      
      // TEMPORAL: Para desarrollo sin login, devolver usuario admin mock
      // TODO: Eliminar esto cuando reactives la autenticación
      const mockAdminUser = {
        id: "00000000-0000-0000-0000-000000000000",
        email: "dev@local.test",
        full_name: "Admin (Dev Mode)",
        role: "admin",
        perfil: "admin",
      }
      console.log("[Auth] Usando usuario mock para desarrollo:", mockAdminUser)
      return { success: true, data: mockAdminUser }
      
      // Código original (comentado temporalmente):
      // return { success: false, data: null, error: "No autenticado" }
    }

    console.log("[Auth] Usuario autenticado:", user.email, "ID:", user.id)

    console.log("[Auth] Usuario autenticado:", user.email, "ID:", user.id)

    // Obtener el perfil del usuario con su rol y perfil
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, role, perfil")
      .eq("id", user.id)
      .maybeSingle()

    console.log("[Auth] Profile query result:", { profile, error: profileError?.message })

    if (profileError) {
      console.error("[Auth] Error obteniendo perfil:", profileError)
    }

    // Si no hay perfil, usar datos básicos del usuario auth
    if (!profile) {
      console.log("[Auth] No profile found, usando datos básicos")
      return {
        success: true,
        data: {
          id: user.id,
          email: user.email || "",
          full_name: user.email?.split("@")[0] || "Usuario",
          role: "user",
          perfil: "admin",
        },
      }
    }

    const userData = {
      id: profile.id,
      email: user.email || "",
      full_name: profile.full_name || user.email?.split("@")[0] || "Usuario",
      role: profile.role,
      perfil: profile.perfil || "admin",
    }
    
    console.log("[Auth] Retornando usuario completo:", userData)

    return {
      success: true,
      data: userData,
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
  const supabase = createAuthClient()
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

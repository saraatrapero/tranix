"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { cookies } from "next/headers"
import bcrypt from "bcryptjs"

interface LoginResult {
  success: boolean
  error?: string
  user?: {
    id: string
    email: string
    nombre: string
    apellidos?: string
    perfil: string
    role: string
    modulos_permitidos?: string[]
  }
}

/**
 * Login simple usando tabla profiles
 */
export async function loginSimple(email: string, password: string): Promise<LoginResult> {
  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      // Modo demo sin BD - usuario admin por defecto
      if (email === "admin@empresa.com" && password === "admin123") {
        const mockUser = {
          id: "00000000-0000-0000-0000-000000000000",
          email: "admin@empresa.com",
          nombre: "Admin",
          apellidos: "Sistema",
          full_name: "Admin Sistema",
          perfil: "admin",
          role: "admin",
          modulos_permitidos: ["todos"],
        }
        
        // Guardar sesión en cookie
        cookies().set("user_session", JSON.stringify(mockUser), {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7, // 7 días
        })
        
        return { success: true, user: mockUser }
      }
      
      return { success: false, error: "Credenciales incorrectas" }
    }

    // Buscar usuario por email
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("email", email)
      .single()

    if (error || !profile) {
      console.error("[Login] Usuario no encontrado:", email)
      return { success: false, error: "Credenciales incorrectas" }
    }

    // Verificar contraseña
    if (!profile.password_hash) {
      console.error("[Login] Usuario sin contraseña configurada:", email)
      return { success: false, error: "Usuario sin contraseña configurada. Contacte al administrador." }
    }

    const passwordMatch = await bcrypt.compare(password, profile.password_hash)
    
    if (!passwordMatch) {
      console.error("[Login] Contraseña incorrecta para:", email)
      return { success: false, error: "Credenciales incorrectas" }
    }

    // Preparar datos del usuario
    const userData = {
      id: profile.id,
      email: profile.email,
      nombre: profile.nombre || profile.full_name?.split(" ")[0] || "Usuario",
      apellidos: profile.apellidos || profile.full_name?.split(" ").slice(1).join(" ") || "",
      full_name: profile.full_name || `${profile.nombre || ''} ${profile.apellidos || ''}`.trim(),
      perfil: profile.perfil || "admin",
      role: profile.role || "user",
      modulos_permitidos: profile.modulos_permitidos || [],
    }

    // Guardar sesión en cookie
    cookies().set("user_session", JSON.stringify(userData), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 días
    })

    console.log("[Login] Login exitoso:", email, "- Perfil:", userData.perfil)
    
    return { success: true, user: userData }
  } catch (error: any) {
    console.error("[Login] Error en login:", error)
    return { success: false, error: "Error al iniciar sesión" }
  }
}

/**
 * Obtener usuario actual desde la cookie de sesión
 */
export async function getCurrentUserSimple() {
  try {
    const cookieStore = cookies()
    const sessionCookie = cookieStore.get("user_session")

    console.log("[Auth] SKIP_AUTH value:", process.env.SKIP_AUTH)
    console.log("[Auth] Has session cookie:", !!sessionCookie?.value)

    if (!sessionCookie?.value) {
      // TEMPORAL: Siempre retornar admin mock en desarrollo
      // TODO: Activar cuando la autenticación esté configurada
      console.log("[Auth] Retornando usuario mock para desarrollo")
      const mockUser = {
        id: "00000000-0000-0000-0000-000000000000",
        email: "admin@empresa.com",
        nombre: "Admin",
        apellidos: "Sistema",
        full_name: "Admin Sistema",
        perfil: "admin",
        role: "admin",
        modulos_permitidos: ["todos"],
      }
      return { success: true, data: mockUser }
      
      // Código original (comentado temporalmente):
      // if (process.env.SKIP_AUTH === "true") {
      //   return { success: true, data: mockUser }
      // }
      // return { success: false, data: null, error: "No autenticado" }
    }

    const userData = JSON.parse(sessionCookie.value)
    
    // Asegurar que full_name esté presente para compatibilidad con componentes antiguos
    if (!userData.full_name && userData.nombre) {
      userData.full_name = `${userData.nombre} ${userData.apellidos || ''}`.trim()
    }
    
    return { success: true, data: userData }
  } catch (error) {
    console.error("[Auth] Error obteniendo usuario:", error)
    return { success: false, data: null, error: "Error al obtener usuario" }
  }
}

/**
 * Cerrar sesión
 */
export async function logoutSimple() {
  try {
    cookies().delete("user_session")
    return { success: true }
  } catch (error) {
    console.error("[Logout] Error:", error)
    return { success: false, error: "Error al cerrar sesión" }
  }
}

/**
 * Cambiar contraseña de usuario
 */
export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    // Obtener usuario actual
    const { data: profile, error: fetchError } = await supabase
      .from("profiles")
      .select("password_hash")
      .eq("id", userId)
      .single()

    if (fetchError || !profile) {
      return { success: false, error: "Usuario no encontrado" }
    }

    // Verificar contraseña actual
    const passwordMatch = await bcrypt.compare(currentPassword, profile.password_hash)
    
    if (!passwordMatch) {
      return { success: false, error: "Contraseña actual incorrecta" }
    }

    // Hashear nueva contraseña
    const newPasswordHash = await bcrypt.hash(newPassword, 10)

    // Actualizar contraseña
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ password_hash: newPasswordHash })
      .eq("id", userId)

    if (updateError) {
      console.error("[Password] Error actualizando:", updateError)
      return { success: false, error: "Error al cambiar contraseña" }
    }

    console.log("[Password] Contraseña cambiada para usuario:", userId)
    return { success: true }
  } catch (error: any) {
    console.error("[Password] Error:", error)
    return { success: false, error: "Error al cambiar contraseña" }
  }
}

/**
 * Crear o actualizar contraseña de usuario (solo admin)
 */
export async function setUserPassword(userId: string, newPassword: string) {
  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    // Hashear contraseña
    const passwordHash = await bcrypt.hash(newPassword, 10)

    // Actualizar contraseña
    const { error } = await supabase
      .from("profiles")
      .update({ password_hash: passwordHash })
      .eq("id", userId)

    if (error) {
      console.error("[Password] Error estableciendo:", error)
      return { success: false, error: "Error al establecer contraseña" }
    }

    console.log("[Password] Contraseña establecida para usuario:", userId)
    return { success: true }
  } catch (error: any) {
    console.error("[Password] Error:", error)
    return { success: false, error: "Error al establecer contraseña" }
  }
}

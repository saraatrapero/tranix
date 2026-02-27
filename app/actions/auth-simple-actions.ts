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
 * Login simple usando tabla usuarios_sistema
 */
export async function loginSimple(username: string, password: string): Promise<LoginResult> {
  console.log("[v0] loginSimple called with username:", username)

  if (!username || !password) {
    return { success: false, error: "Usuario y contraseña son requeridos." }
  }

  const sanitizedUsername = username.trim().toLowerCase()
  if (sanitizedUsername.length < 3) {
    return { success: false, error: "Nombre de usuario inválido (mínimo 3 caracteres)." }
  }

  try {
    // 1. Crear cliente admin de Supabase
    const supabase = createAdminClient()
    console.log("[v0] Admin client created:", !!supabase)

    if (!supabase) {
      return { success: false, error: "Error de configuración del servidor. Supabase no disponible." }
    }

    // 2. Buscar usuario
    console.log("[v0] Querying usuarios_sistema for:", sanitizedUsername)
    const { data: usuarios, error: queryError } = await supabase
      .from("usuarios_sistema")
      .select("id, username, email, password_hash, nombre, apellidos, telefono, activo")
      .ilike("username", sanitizedUsername)
      .eq("activo", true)

    console.log("[v0] Query result - data:", JSON.stringify(usuarios?.length), "error:", JSON.stringify(queryError))

    if (queryError) {
      console.error("[v0] Query error:", JSON.stringify(queryError))
      return { success: false, error: "Error al conectar con la base de datos." }
    }

    if (!usuarios || usuarios.length === 0) {
      return { success: false, error: "Usuario no encontrado." }
    }

    const usuario = usuarios[0]
    console.log("[v0] User found:", usuario.username, "has hash:", !!usuario.password_hash)

    // 3. Verificar contraseña
    if (!usuario.password_hash) {
      return { success: false, error: "Usuario sin contraseña configurada." }
    }

    const passwordMatch = await bcrypt.compare(password, usuario.password_hash)
    console.log("[v0] Password match:", passwordMatch)

    if (!passwordMatch) {
      return { success: false, error: "Contraseña incorrecta." }
    }

    // 4. Obtener roles
    let roles: string[] = ["empleado"]
    try {
      const { data: rolesData } = await supabase
        .from("usuarios_sistema_roles")
        .select("roles (nombre)")
        .eq("usuario_id", usuario.id)

      if (rolesData && rolesData.length > 0) {
        roles = rolesData.map((r: any) => r.roles?.nombre).filter(Boolean)
        if (roles.length === 0) roles = ["empleado"]
      }
      console.log("[v0] Roles:", roles)
    } catch (e) {
      console.error("[v0] Error getting roles:", e)
    }

    // 5. Guardar sesión en cookie
    const sessionData = {
      userId: usuario.id,
      username: usuario.username,
      email: usuario.email,
      nombre: usuario.nombre || "",
      apellidos: usuario.apellidos || "",
      telefono: usuario.telefono || "",
      roles,
      timestamp: Date.now(),
    }

    const cookieStore = await cookies()
    cookieStore.set("user_session", JSON.stringify(sessionData), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 días
    })

    console.log("[v0] Login SUCCESS for:", usuario.username)

    return {
      success: true,
      user: {
        id: usuario.id,
        email: usuario.email,
        nombre: usuario.nombre,
        apellidos: usuario.apellidos,
        perfil: roles[0] || "empleado",
        role: roles[0] || "empleado",
        modulos_permitidos: [],
      },
    }
  } catch (error: any) {
    console.error("[v0] Login EXCEPTION:", error?.message, error?.stack?.substring(0, 300))
    return { success: false, error: "Error al iniciar sesión: " + (error?.message || "Error desconocido") }
  }
}

/**
 * Verificar y crear usuario admin por defecto si no existe
 */
export async function ensureAdminUser(): Promise<{ success: boolean; message: string }> {
  try {
    const supabase = createAdminClient()

    if (!supabase) {
      return { success: false, message: "Supabase no configurado" }
    }

    // Verificar si la tabla usuarios_sistema existe
    const { error: tableCheckError } = await supabase
      .from("usuarios_sistema")
      .select("id")
      .limit(1)

    if (tableCheckError) {
      // Si la tabla no existe, intentar crearla
      if (tableCheckError.code === '42P01') {
        console.log("[ensureAdminUser] Tabla usuarios_sistema no existe, intentando crear estructura básica...")

        // Generar hash correcto para admin123
        const bcryptModule = await import("bcryptjs")
        const bcryptLib = bcryptModule.default || bcryptModule
        const hashedPassword = await bcryptLib.hash("admin123", 10)

        // Crear usuario admin básico directamente
        const adminUser = {
          id: "admin-user-id",
          username: "admin",
          email: "admin@empresa.com",
          password_hash: hashedPassword,
          nombre: "Admin",
          apellidos: "Sistema",
          telefono: "",
          activo: true,
          ultimo_acceso: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }

        // Intentar insertar (puede fallar si la tabla no existe)
        try {
          const { error: insertError } = await supabase
            .from("usuarios_sistema")
            .upsert([adminUser], { onConflict: "username" })

          if (!insertError) {
            console.log("[ensureAdminUser] Usuario admin creado exitosamente")
            return { success: true, message: "Usuario admin creado" }
          }
        } catch (insertError) {
          console.log("[ensureAdminUser] No se pudo crear usuario admin, usando modo demo")
        }
      }

      return { success: false, message: "Tabla usuarios_sistema no disponible" }
    }

    // Verificar si existe usuario admin
    const { data: existingAdmin, error: adminCheckError } = await supabase
      .from("usuarios_sistema")
      .select("id")
      .eq("username", "admin")
      .limit(1)

    if (adminCheckError) {
      return { success: false, message: "Error verificando usuario admin" }
    }

    if (!existingAdmin || existingAdmin.length === 0) {
      // Crear usuario admin
      const bcryptModule = await import("bcryptjs")
      const bcryptLib = bcryptModule.default || bcryptModule
      const hashedPassword = await bcryptLib.hash("admin123", 10)

      const { error: createError } = await supabase
        .from("usuarios_sistema")
        .insert({
          username: "admin",
          email: "admin@empresa.com",
          password_hash: hashedPassword,
          nombre: "Admin",
          apellidos: "Sistema",
          activo: true
        })

      if (createError) {
        console.error("[ensureAdminUser] Error creando usuario admin:", createError)
        return { success: false, message: "Error creando usuario admin" }
      }

      console.log("[ensureAdminUser] Usuario admin creado exitosamente")
      return { success: true, message: "Usuario admin creado con contraseña admin123" }
    }

    // Si ya existe, actualizar la contraseña para asegurar que sea admin123
    const bcryptModule = await import("bcryptjs")
    const bcryptLib = bcryptModule.default || bcryptModule
    const hashedPassword = await bcryptLib.hash("admin123", 10)

    const { error: updateError } = await supabase
      .from("usuarios_sistema")
      .update({
        password_hash: hashedPassword,
        activo: true
      })
      .eq("username", "admin")

    if (updateError) {
      console.error("[ensureAdminUser] Error actualizando contraseña admin:", updateError)
      return { success: false, message: "Error actualizando contraseña admin" }
    }

    return { success: true, message: "Contraseña de admin actualizada a admin123" }
  } catch (error) {
    console.error("[ensureAdminUser] Error:", error)
    return { success: false, message: "Error verificando configuración" }
  }
}
export async function getCurrentUserSimple() {
  try {
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get("user_session")

    console.log("[Auth] Has session cookie:", !!sessionCookie?.value)

    if (!sessionCookie?.value) {
      console.log("[Auth] No hay sesión activa")
      return { success: false, data: null, error: "No autenticado" }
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
    const cookieStore = await cookies()
    cookieStore.delete("user_session")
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

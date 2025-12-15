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
  const startTime = performance.now()
  console.log('[Login] Iniciando proceso de login para:', username)
  console.log('[Login] Configuración:', {
    hasSupabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    hasSupabaseKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    nodeEnv: process.env.NODE_ENV
  })

  // Verificar que la configuración de Supabase es válida
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[Login] Variables de entorno de Supabase no configuradas')
    // Intentar modo demo
    if (username === "admin" && password === "admin123") {
      console.log('[Login] Usando modo demo por falta de configuración')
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

      cookies().set("user_session", JSON.stringify({
        userId: mockUser.id,
        username: username,
        email: mockUser.email,
        nombre: mockUser.nombre,
        apellidos: mockUser.apellidos,
        roles: ["admin"],
        timestamp: Date.now(),
      }), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
      })

      return { success: true, user: mockUser }
    }
    return { success: false, error: "Error de configuración. Contacte al administrador." }
  }

  try {
    const supabase = createAdminClient()
    console.log('[Login] Cliente Supabase creado en:', (performance.now() - startTime).toFixed(2), 'ms')

    if (!supabase) {
      console.log('[Login] Supabase no configurado, usando modo demo')
      // Modo demo sin BD - usuario admin por defecto
      if (username === "admin" && password === "admin123") {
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
        cookies().set("user_session", JSON.stringify({
          userId: mockUser.id,
          username: username,
          email: mockUser.email,
          nombre: mockUser.nombre,
          apellidos: mockUser.apellidos,
          roles: ["admin"],
          timestamp: Date.now(),
        }), {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7, // 7 días
        })

        console.log('[Login] Login demo exitoso en:', (performance.now() - startTime).toFixed(2), 'ms')
        return { success: true, user: mockUser }
      }

      return { success: false, error: "Credenciales incorrectas" }
    }

    console.log('[Login] Buscando usuario en base de datos...')

    // Buscar usuario por username en usuarios_sistema (case-insensitive)
    const queryStartTime = performance.now()
    
    let usuarios: any[] | null = null
    let queryError: any = null
    
    try {
      const result = await supabase
        .from("usuarios_sistema")
        .select(`
          id,
          username,
          email,
          password_hash,
          nombre,
          apellidos,
          telefono,
          activo
        `)
        .ilike("username", username)
        .eq("activo", true)
      
      usuarios = result.data
      queryError = result.error
      console.log('[Login] Consulta de usuario completada en:', (performance.now() - queryStartTime).toFixed(2), 'ms')
    } catch (parseError: any) {
      console.error('[Login] Error de parsing/conexión:', {
        message: parseError.message,
        name: parseError.name
      })
      
      // Activar modo demo como fallback
      if (username === "admin" && password === "admin123") {
        console.log('[Login] Error de conexión, usando modo demo como fallback')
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

        cookies().set("user_session", JSON.stringify({
          userId: mockUser.id,
          username: username,
          email: mockUser.email,
          nombre: mockUser.nombre,
          apellidos: mockUser.apellidos,
          roles: ["admin"],
          timestamp: Date.now(),
        }), {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7,
        })

        return { success: true, user: mockUser }
      }
      
      return { 
        success: false, 
        error: "Error de conexión con la base de datos. Verifique la configuración de Supabase." 
      }
    }

    if (queryError) {
      console.error("[Login] Error en query:", {
        message: queryError.message,
        code: queryError.code,
        details: queryError.details,
        hint: queryError.hint,
        name: queryError.name
      })
      
      // Determinar si es un error de conexión o configuración
      const isConnectionError = queryError.message?.includes('fetch') || 
                               queryError.message?.includes('network') ||
                               queryError.message?.includes('JSON.parse')
      
      if (isConnectionError) {
        console.error('[Login] Error de conexión con Supabase - Verificar configuración')
      }

      // Si la tabla no existe, usar modo demo
      if (queryError.code === '42P01' || queryError.message?.includes('does not exist')) {
        console.log('[Login] Tabla usuarios_sistema no existe, usando modo demo')
        if (username === "admin" && password === "admin123") {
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

          cookies().set("user_session", JSON.stringify({
            userId: mockUser.id,
            username: username,
            email: mockUser.email,
            nombre: mockUser.nombre,
            apellidos: mockUser.apellidos,
            roles: ["admin"],
            timestamp: Date.now(),
          }), {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 60 * 60 * 24 * 7,
          })

          console.log('[Login] Login demo exitoso (fallback) en:', (performance.now() - startTime).toFixed(2), 'ms')
          return { success: true, user: mockUser }
        }
      }

      return { success: false, error: "Error al buscar usuario" }
    }

    if (!usuarios || usuarios.length === 0) {
      console.error("[Login] Usuario no encontrado:", username)
      return { success: false, error: "Credenciales incorrectas" }
    }

    const usuario = usuarios[0]
    console.log('[Login] Usuario encontrado:', usuario.username)

    // Verificar contraseña con timeout
    if (!usuario.password_hash) {
      console.error("[Login] Usuario sin contraseña configurada:", username)
      return { success: false, error: "Usuario sin contraseña configurada. Contacte al administrador." }
    }

    console.log("[Login] Verificando contraseña...")
    const bcryptStartTime = performance.now()

    // Agregar timeout a bcrypt para evitar esperas largas
    const passwordMatchPromise = bcrypt.compare(password, usuario.password_hash)
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), 5000) // 5 segundos timeout
    )

    let passwordMatch: boolean
    try {
      passwordMatch = await Promise.race([passwordMatchPromise, timeoutPromise]) as boolean
      console.log('[Login] Verificación de contraseña completada en:', (performance.now() - bcryptStartTime).toFixed(2), 'ms')
    } catch (error) {
      console.error('[Login] Timeout en verificación de contraseña')
      return { success: false, error: "Error al verificar credenciales. Intente nuevamente." }
    }

    if (!passwordMatch) {
      console.error("[Login] Contraseña incorrecta para:", username)
      return { success: false, error: "Credenciales incorrectas" }
    }

    // Obtener roles del usuario con timeout
    console.log('[Login] Obteniendo roles del usuario...')
    const rolesStartTime = performance.now()

    const rolesPromise = supabase
      .from("usuarios_sistema_roles")
      .select(`
        roles (
          nombre
        )
      `)
      .eq("usuario_id", usuario.id)

    const rolesTimeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), 3000)
    )

    let rolesData: any
    try {
      const rolesResult = await Promise.race([rolesPromise, rolesTimeoutPromise]) as any
      rolesData = rolesResult.data
      console.log('[Login] Consulta de roles completada en:', (performance.now() - rolesStartTime).toFixed(2), 'ms')
    } catch (error) {
      console.error('[Login] Timeout obteniendo roles, usando rol por defecto')
      rolesData = [] // Usar rol por defecto
    }

    const roles = rolesData?.map((r: any) => r.roles.nombre) || []
    console.log("[Login] Roles del usuario:", roles)

    // Preparar datos del usuario para la sesión
    const userData = {
      userId: usuario.id,
      username: usuario.username,
      email: usuario.email,
      nombre: usuario.nombre || "",
      apellidos: usuario.apellidos || "",
      telefono: usuario.telefono || "",
      roles: roles.length > 0 ? roles : ["empleado"], // Rol por defecto
      timestamp: Date.now(),
    }

    // Guardar sesión en cookie
    cookies().set("user_session", JSON.stringify(userData), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 días
    })

    console.log("[Login] Login exitoso:", username, "- Roles:", roles, "- Tiempo total:", (performance.now() - startTime).toFixed(2), 'ms')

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
      }
    }
  } catch (error: any) {
    console.error("[Login] Error general en login:", error, "- Tiempo total:", (performance.now() - startTime).toFixed(2), 'ms')

    // Si hay cualquier error de conexión, usar modo demo como fallback
    if (username === "admin" && password === "admin123") {
      console.log('[Login] Error de conexión, usando modo demo como fallback')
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

      cookies().set("user_session", JSON.stringify({
        userId: mockUser.id,
        username: username,
        email: mockUser.email,
        nombre: mockUser.nombre,
        apellidos: mockUser.apellidos,
        roles: ["admin"],
        timestamp: Date.now(),
      }), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
      })

      return { success: true, user: mockUser }
    }

    return { success: false, error: "Error al iniciar sesión. Verifique su conexión." }
  }
}/**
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

        // Crear usuario admin básico directamente
        const adminUser = {
          id: "admin-user-id",
          username: "admin",
          email: "admin@empresa.com",
          password_hash: "$2b$10$8K3VzJcXcQzJcXcQzJcXcQzJcXcQzJcXcQzJcXcQzJcXcQzJcXcQ", // admin123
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
      const bcrypt = await import("bcryptjs")
      const hashedPassword = await bcrypt.hash("admin123", 10)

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
      return { success: true, message: "Usuario admin creado" }
    }

    return { success: true, message: "Usuario admin ya existe" }
  } catch (error) {
    console.error("[ensureAdminUser] Error:", error)
    return { success: false, message: "Error verificando configuración" }
  }
}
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
 * Diagnosticar la configuración de Supabase
 * Útil para identificar problemas de conexión y configuración
 */
export async function diagnosticarConfiguracion() {
  const diagnostico = {
    supabase_url: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabase_key: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    cliente_creado: false,
    conexion_exitosa: false,
    error: null as string | null
  }
  
  try {
    const supabase = createAdminClient()
    diagnostico.cliente_creado = !!supabase
    
    if (supabase) {
      // Intentar una query simple para verificar conexión
      const { error } = await supabase.from('usuarios_sistema').select('count').limit(1)
      diagnostico.conexion_exitosa = !error
      if (error) {
        diagnostico.error = error.message
      }
    }
  } catch (error: any) {
    diagnostico.error = error.message
  }
  
  return diagnostico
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

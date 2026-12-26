"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { createAdminClient } from "@/lib/supabase/server"
import { signSession } from "@/lib/session"
import { cookies, headers } from "next/headers"
import bcrypt from "bcryptjs"
import { registrarActividad } from "@/lib/registro-actividad"
import { checkRateLimit, clearRateLimit, RATE_LIMIT_CONFIGS, logSecurityEvent, sanitizeUsername } from "@/lib/security"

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
 * Con protección contra ataques de fuerza bruta
 */
export async function loginSimple(username: string, password: string): Promise<LoginResult> {
  const startTime = performance.now()
  
  // Obtener IP del cliente para rate limiting
  let clientIP = 'unknown'
  try {
    const headersList = await headers()
    clientIP = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() || 
               headersList.get('x-real-ip') || 
               'unknown'
  } catch (e) {
    registrarErrorServidor('[Login] Error obteniendo headers:', e)
  }
  
  // Sanitizar username - simplificado para evitar bloqueos
  const sanitizedUsername = username?.trim().toLowerCase()
  if (!sanitizedUsername || sanitizedUsername.length < 3) {
    return { success: false, error: "Nombre de usuario inválido (mínimo 3 caracteres)." }
  }

  const rateLimitKey = `login_${clientIP}`
  
  // Rate limiting con try-catch para evitar errores
  try {
    const rateLimit = checkRateLimit(rateLimitKey, RATE_LIMIT_CONFIGS.login)
    
    if (!rateLimit.allowed) {
      const blockedMinutes = rateLimit.blockedUntil ? 
        Math.ceil((rateLimit.blockedUntil.getTime() - Date.now()) / 60000) : 30
      return { 
        success: false, 
        error: `Demasiados intentos fallidos. Bloqueado por ${blockedMinutes} minutos.` 
      }
    }
  } catch (e) {
    registrarErrorServidor('[Login] Error en rate limiting:', e)
    // Continuar sin rate limiting si falla
  }

  logger.log('[Login] Iniciando proceso de login para:', sanitizedUsername)

  try {
    const supabase = createAdminClient()
    logger.log('[Login] Cliente Supabase creado en:', (performance.now() - startTime).toFixed(2), 'ms')

    if (!supabase) {
      registrarErrorServidor('[Login] Supabase no configurado - verificar variables de entorno')
      return { success: false, error: "Error de configuración del servidor. Contacte al administrador." }
    }

    logger.log('[Login] Buscando usuario en base de datos...')

    // Buscar usuario por username en usuarios_sistema (case-insensitive)
    const queryStartTime = performance.now()
    const { data: usuarios, error: queryError } = await supabase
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
      .ilike("username", sanitizedUsername)
      .eq("activo", true)

    logger.log('[Login] Consulta de usuario completada en:', (performance.now() - queryStartTime).toFixed(2), 'ms')

    if (queryError) {
      // Extraer propiedades del error de forma segura
      let errorInfo = 'Error al consultar base de datos'
      let hasTableNotFoundError = false
      
      try {
        const errorCode = (queryError as any).code
        const errorMessage = (queryError as any).message || ''
        const errorDetails = (queryError as any).details
        
        hasTableNotFoundError = errorCode === '42P01'
        
        // Truncar mensajes largos (probablemente HTML)
        const truncatedMessage = errorMessage.length > 200 ? errorMessage.substring(0, 200) + '... (truncated)' : errorMessage
        
        errorInfo = `Code: ${errorCode || 'N/A'}, Message: ${truncatedMessage}, Details: ${errorDetails || 'N/A'}`
      } catch (e) {
        // Si falla al extraer info del error
        registrarErrorServidor("[Login] Error extrayendo info del error:", e)
      }
      
      registrarErrorServidor("[Login] Error en query:", errorInfo)

      if (hasTableNotFoundError) {
        return { success: false, error: "La tabla de usuarios no existe. Ejecute los scripts de configuración de la base de datos." }
      }

      return { success: false, error: "Error al conectar con la base de datos. Intente nuevamente." }
    }

    if (!usuarios || usuarios.length === 0) {
      registrarErrorServidor("[Login] Usuario no encontrado:", sanitizedUsername)
      try { logSecurityEvent({ type: 'login_failure', ip: clientIP, username: sanitizedUsername, details: 'Usuario no encontrado' }) } catch(e) {}
      await registrarActividad({ tipo: "login_fallido", username: sanitizedUsername, resumen: "Intento de acceso con usuario inexistente" })
      return { success: false, error: "Usuario no encontrado. Verifica que el nombre de usuario sea correcto." }
    }

    const usuario = usuarios[0]
    logger.log('[Login] Usuario encontrado:', usuario.username)

    // Verificar contraseña con timeout
    if (!usuario.password_hash) {
      registrarErrorServidor("[Login] Usuario sin contraseña configurada:", sanitizedUsername)
      return { success: false, error: "Usuario sin contraseña configurada. Contacte al administrador." }
    }

    logger.log("[Login] Verificando contraseña...")
    const bcryptStartTime = performance.now()

    // Agregar timeout a bcrypt para evitar esperas largas
    const passwordMatchPromise = bcrypt.compare(password, usuario.password_hash)
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), 5000) // 5 segundos timeout
    )

    let passwordMatch: boolean
    try {
      passwordMatch = await Promise.race([passwordMatchPromise, timeoutPromise]) as boolean
      logger.log('[Login] Verificación de contraseña completada en:', (performance.now() - bcryptStartTime).toFixed(2), 'ms')
    } catch (error) {
      registrarErrorServidor('[Login] Timeout en verificación de contraseña')
      return { success: false, error: "Error al verificar credenciales. Intente nuevamente." }
    }

    if (!passwordMatch) {
      registrarErrorServidor("[Login] Contraseña incorrecta para:", sanitizedUsername)
      try { logSecurityEvent({ type: 'login_failure', ip: clientIP, username: sanitizedUsername, userId: usuario.id, details: 'Contraseña incorrecta' }) } catch(e) {}
      await registrarActividad({ tipo: "login_fallido", usuario_id: usuario.id, username: usuario.username, usuario_nombre: [usuario.nombre, usuario.apellidos].filter(Boolean).join(" ") || null, resumen: "Contraseña incorrecta" })
      return { success: false, error: "Contraseña incorrecta. Verifica que la contraseña sea correcta." }
    }

    // Login exitoso - limpiar rate limiting
    try { clearRateLimit(rateLimitKey) } catch(e) {}
    try { logSecurityEvent({ type: 'login_success', ip: clientIP, username: sanitizedUsername, userId: usuario.id }) } catch(e) {}

    // Obtener roles del usuario con timeout
    logger.log('[Login] Obteniendo roles del usuario...')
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
      logger.log('[Login] Consulta de roles completada en:', (performance.now() - rolesStartTime).toFixed(2), 'ms')
    } catch (error) {
      registrarErrorServidor('[Login] Timeout obteniendo roles, usando rol por defecto')
      rolesData = [] // Usar rol por defecto
    }

    const roles = rolesData?.map((r: any) => r.roles.nombre) || []
    logger.log("[Login] Roles del usuario:", roles)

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
    const cookieStore = await cookies()
    cookieStore.set("user_session", await signSession(userData), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production" || process.env.STUDIO_PREVIEW === "true",
      sameSite: process.env.STUDIO_PREVIEW === "true" ? "none" : "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 días
    })

    logger.log("[Login] Cookie de sesión creada para:", username)

    await registrarActividad({
      tipo: "login",
      usuario_id: usuario.id,
      username: usuario.username,
      usuario_nombre: [usuario.nombre, usuario.apellidos].filter(Boolean).join(" ") || null,
      roles: userData.roles,
      resumen: "Inicio de sesión",
    })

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
    registrarErrorServidor("[Login] Error general en login:", error, "- Tiempo total:", (performance.now() - startTime).toFixed(2), 'ms')
    return { success: false, error: "Error al iniciar sesión. Verifique su conexión e intente nuevamente." }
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
        logger.log("[ensureAdminUser] Tabla usuarios_sistema no existe, intentando crear estructura básica...")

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
            logger.log("[ensureAdminUser] Usuario admin creado exitosamente")
            return { success: true, message: "Usuario admin creado" }
          }
        } catch (insertError) {
          logger.log("[ensureAdminUser] No se pudo crear usuario admin, usando modo demo")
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
        registrarErrorServidor("[ensureAdminUser] Error creando usuario admin:", createError)
        return { success: false, message: "Error creando usuario admin" }
      }

      logger.log("[ensureAdminUser] Usuario admin creado exitosamente")
      return { success: true, message: "Usuario admin creado con contraseña admin123" }
    }

    // Si ya existe, no se toca nada (nunca restablecer contraseñas)
    return { success: true, message: "Usuario admin ya existe" }
  } catch (error) {
    registrarErrorServidor("[ensureAdminUser] Error:", error)
    return { success: false, message: "Error verificando configuración" }
  }
}
export async function getCurrentUserSimple() {
  try {
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get("user_session")

    logger.log("[Auth] Has session cookie:", !!sessionCookie?.value)

    if (!sessionCookie?.value) {
      logger.log("[Auth] No hay sesión activa")
      return { success: false, data: null, error: "No autenticado" }
    }

    const userData = JSON.parse(sessionCookie.value)
    
    // Asegurar que full_name esté presente para compatibilidad con componentes antiguos
    if (!userData.full_name && userData.nombre) {
      userData.full_name = `${userData.nombre} ${userData.apellidos || ''}`.trim()
    }
    
    return { success: true, data: userData }
  } catch (error) {
    registrarErrorServidor("[Auth] Error obteniendo usuario:", error)
    return { success: false, data: null, error: "Error al obtener usuario" }
  }
}

/**
 * Cerrar sesión
 */
export async function logoutSimple() {
  try {
    await registrarActividad({ tipo: "logout", resumen: "Cierre de sesión" })
    const cookieStore = await cookies()
    cookieStore.delete("user_session")
    return { success: true }
  } catch (error) {
    registrarErrorServidor("[Logout] Error:", error)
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
      registrarErrorServidor("[Password] Error actualizando:", updateError)
      return { success: false, error: "Error al cambiar contraseña" }
    }

    logger.log("[Password] Contraseña cambiada para usuario:", userId)
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[Password] Error:", error)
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
      registrarErrorServidor("[Password] Error estableciendo:", error)
      return { success: false, error: "Error al establecer contraseña" }
    }

    logger.log("[Password] Contraseña establecida para usuario:", userId)
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[Password] Error:", error)
    return { success: false, error: "Error al establecer contraseña" }
  }
}

/**
 * Helpers para autenticación y gestión de permisos
 */

import { cookies } from "next/headers"
import { createAdminClient } from "./supabase/server"
import bcrypt from "bcryptjs"

export interface UsuarioSistema {
  id: string
  username: string
  email: string
  nombre: string
  apellidos: string
  telefono?: string
  activo: boolean
  roles: string[]
  permisos: {
    [modulo: string]: {
      puede_ver: boolean
      puede_crear: boolean
      puede_editar: boolean
      puede_eliminar: boolean
      solo_asignados: boolean
    }
  }
}

/**
 * Obtener usuario actual desde la sesión
 */
export async function getUsuarioActual(): Promise<UsuarioSistema | null> {
  const cookieStore = cookies()
  const sessionCookie = cookieStore.get("user_session")

  if (!sessionCookie) {
    return null
  }

  try {
    const sessionData = JSON.parse(sessionCookie.value)
    const userId = sessionData.userId
    const sessionRoles: string[] = sessionData.roles || []

    // Intentar usar el cliente admin para obtener datos ricos desde la BD.
    // Si no es posible (variables de entorno no configuradas), devolvemos
    // un usuario mínimo basado en la cookie para restaurar la UI rápidamente.
    try {
      const supabase = createAdminClient()
      // Obtener datos del usuario
      const { data: usuario, error } = await supabase
        .from("usuarios_sistema")
        .select("*")
        .eq("id", userId)
        .eq("activo", true)
        .single()

      if (error || !usuario) {
        // Caer a fallback si no se pudo leer de la BD
        console.warn('[getUsuarioActual] No se pudo cargar usuario desde BD, usando cookie fallback', error)
        return {
          id: userId,
          username: sessionData.username || "",
          email: sessionData.email || "",
          nombre: sessionData.nombre || sessionData.username || "",
          apellidos: sessionData.apellidos || "",
          telefono: sessionData.telefono,
          activo: true,
          roles: sessionRoles,
          permisos: {},
        }
      }

      // Obtener roles
      const { data: rolesData } = await supabase
        .from("usuarios_sistema_roles")
        .select(`
          roles (
            nombre
          )
        `)
        .eq("usuario_id", userId)

      const roles = rolesData?.map((r: any) => r.roles.nombre) || sessionRoles
      console.log("[getUsuarioActual] Roles cargados:", { userId, rolesData, roles })

      // Obtener permisos a través de roles
      const { data: permisosData } = await supabase
        .from("usuarios_sistema_roles")
        .select(`
          roles (
            permisos_modulos (
              puede_ver,
              puede_crear,
              puede_editar,
              puede_eliminar,
              solo_asignados,
              modulos (
                nombre
              )
            )
          )
        `)
        .eq("usuario_id", userId)

      const permisos: any = {}
      permisosData?.forEach((item: any) => {
        item.roles?.permisos_modulos?.forEach((permiso: any) => {
          const moduloNombre = permiso.modulos?.nombre
          if (moduloNombre) {
            permisos[moduloNombre] = {
              puede_ver: permiso.puede_ver,
              puede_crear: permiso.puede_crear,
              puede_editar: permiso.puede_editar,
              puede_eliminar: permiso.puede_eliminar,
              solo_asignados: permiso.solo_asignados,
            }
          }
        })
      })

      return {
        id: usuario.id,
        username: usuario.username,
        email: usuario.email,
        nombre: usuario.nombre,
        apellidos: usuario.apellidos,
        telefono: usuario.telefono,
        activo: usuario.activo,
        roles,
        permisos,
      }
    } catch (err) {
      // Si createAdminClient falla (p. ej. falta SUPABASE_SERVICE_ROLE_KEY), devolver fallback
      console.warn('[getUsuarioActual] createAdminClient no disponible, usando cookie fallback', err)
      return {
        id: userId,
        username: sessionData.username || "",
        email: sessionData.email || "",
        nombre: sessionData.nombre || sessionData.username || "",
        apellidos: sessionData.apellidos || "",
        telefono: sessionData.telefono,
        activo: true,
        roles: sessionRoles,
        permisos: {},
      }
    }
  } catch (error) {
    console.error("[getUsuarioActual] Error:", error)
    return null
  }
}

/**
 * Verificar si el usuario tiene permiso para un módulo
 */
export async function tienePermiso(
  modulo: string,
  tipo: "ver" | "crear" | "editar" | "eliminar"
): Promise<boolean> {
  const usuario = await getUsuarioActual()
  if (!usuario) return false

  // Admin siempre tiene todo
  if (usuario.roles.includes("admin")) return true

  const permisoModulo = usuario.permisos[modulo]
  if (!permisoModulo) return false

  switch (tipo) {
    case "ver":
      return permisoModulo.puede_ver
    case "crear":
      return permisoModulo.puede_crear
    case "editar":
      return permisoModulo.puede_editar
    case "eliminar":
      return permisoModulo.puede_eliminar
    default:
      return false
  }
}

/**
 * Obtener módulos accesibles por el usuario
 */
export async function getModulosAccesibles(): Promise<any[]> {
  const usuario = await getUsuarioActual()
  if (!usuario) return []

  const supabase = createAdminClient()
  if (!supabase) return []

  // Admin ve todos los módulos
  if (usuario.roles.includes("admin")) {
    const { data: modulos } = await supabase
      .from("modulos")
      .select("*")
      .eq("activo", true)
      .order("orden")

    return modulos || []
  }

  // Obtener módulos según permisos
  const modulosConPermiso = Object.keys(usuario.permisos).filter(
    (modulo) => usuario.permisos[modulo].puede_ver
  )

  const { data: modulos } = await supabase
    .from("modulos")
    .select("*")
    .in("nombre", modulosConPermiso)
    .eq("activo", true)
    .order("orden")

  return modulos || []
}

/**
 * Verificar credenciales de login
 */
export async function verificarCredenciales(
  username: string,
  password: string
): Promise<{ success: boolean; usuario?: UsuarioSistema; error?: string }> {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    console.log("[verificarCredenciales] Buscando usuario:", username)
    
    // Buscar usuario
    const { data: usuario, error } = await supabase
      .from("usuarios_sistema")
      .select("*")
      .eq("username", username)
      .single()

    console.log("[verificarCredenciales] Usuario encontrado:", usuario ? "SÍ" : "NO", error)

    if (error || !usuario) {
      console.log("[verificarCredenciales] Error al buscar usuario:", error)
      return { success: false, error: "Usuario o contraseña incorrectos" }
    }

    if (!usuario.activo) {
      console.log("[verificarCredenciales] Usuario desactivado")
      return { success: false, error: "Usuario desactivado" }
    }

    // Verificar contraseña
    console.log("[verificarCredenciales] Hash en BD:", usuario.password_hash)
    console.log("[verificarCredenciales] Contraseña ingresada:", password)
    
    const passwordValida = await bcrypt.compare(password, usuario.password_hash)
    
    console.log("[verificarCredenciales] Contraseña válida:", passwordValida)
    
    if (!passwordValida) {
      return { success: false, error: "Usuario o contraseña incorrectos" }
    }

    // Actualizar último acceso
    await supabase
      .from("usuarios_sistema")
      .update({ ultimo_acceso: new Date().toISOString() })
      .eq("id", usuario.id)

    // Obtener roles y permisos
    const { data: rolesData } = await supabase
      .from("usuarios_sistema_roles")
      .select(`
        roles (
          nombre
        )
      `)
      .eq("usuario_id", usuario.id)

    const roles = rolesData?.map((r: any) => r.roles.nombre) || []

    return {
      success: true,
      usuario: {
        id: usuario.id,
        username: usuario.username,
        email: usuario.email,
        nombre: usuario.nombre,
        apellidos: usuario.apellidos,
        telefono: usuario.telefono,
        activo: usuario.activo,
        roles,
        permisos: {}, // Se cargarán después si es necesario
      },
    }
  } catch (error: any) {
    console.error("[verificarCredenciales] Error:", error)
    return { success: false, error: "Error al verificar credenciales" }
  }
}

/**
 * Crear sesión de usuario
 */
export function crearSesion(usuarioId: string, username: string, roles: string[]) {
  const sessionData = {
    userId: usuarioId,
    username,
    roles,
    timestamp: Date.now(),
  }

  cookies().set("user_session", JSON.stringify(sessionData), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 días
    path: "/",
  })
}

/**
 * Cerrar sesión
 */
export function cerrarSesion() {
  cookies().delete("user_session")
}

/**
 * Verificar si el usuario debe ver solo registros asignados
 */
export async function soloVerAsignados(modulo: string): Promise<boolean> {
  const usuario = await getUsuarioActual()
  if (!usuario) return false

  // Admin ve todo
  if (usuario.roles.includes("admin")) return false

  const permisoModulo = usuario.permisos[modulo]
  return permisoModulo?.solo_asignados || false
}

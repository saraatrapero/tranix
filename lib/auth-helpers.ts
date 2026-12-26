import { logger } from "@/lib/logger"
import { signSession, verifySession } from "@/lib/session"
/**
 * Helpers para autenticación y gestión de permisos
 */

import { cookies } from "next/headers"
import { createAdminClient } from "./supabase/server"
import bcrypt from "bcryptjs"

/**
 * Con varios roles, los permisos se suman: si un rol permite algo, se permite.
 * «Solo asignados» solo se mantiene si todos los roles que dan acceso al módulo lo tienen.
 */
function sumarPermiso(actual: any, nuevo: any) {
  if (!actual) {
    return {
      puede_ver: Boolean(nuevo.puede_ver),
      puede_crear: Boolean(nuevo.puede_crear),
      puede_editar: Boolean(nuevo.puede_editar),
      puede_eliminar: Boolean(nuevo.puede_eliminar),
      solo_asignados: Boolean(nuevo.solo_asignados),
    }
  }
  return {
    puede_ver: Boolean(actual.puede_ver || nuevo.puede_ver),
    puede_crear: Boolean(actual.puede_crear || nuevo.puede_crear),
    puede_editar: Boolean(actual.puede_editar || nuevo.puede_editar),
    puede_eliminar: Boolean(actual.puede_eliminar || nuevo.puede_eliminar),
    solo_asignados: Boolean(actual.solo_asignados && nuevo.solo_asignados),
  }
}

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
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get("user_session")

  if (!sessionCookie) {
    return null
  }

  try {
    const sessionData = await verifySession(sessionCookie.value)
    if (!sessionData) return null
    const userId = sessionData.userId

    const supabase = createAdminClient()
    if (!supabase) {
      // Si no hay Supabase, retornar usuario mock desde la sesión
      return {
        id: sessionData.userId,
        username: sessionData.username || 'admin',
        email: sessionData.email || 'admin@empresa.com',
        nombre: sessionData.nombre || 'Admin',
        apellidos: sessionData.apellidos || 'Sistema',
        telefono: sessionData.telefono || '',
        activo: true,
        roles: sessionData.roles || ['admin'],
        permisos: {}
      }
    }

    // Obtener datos del usuario
    const { data: usuario, error } = await supabase
      .from("usuarios_sistema")
      .select("*")
      .eq("id", userId)
      .eq("activo", true)
      .single()

    if (error) {
      // Si hay error (incluyendo JSON.parse), retornar usuario mock desde la sesión
      const errorMsg = (error as any).message || String(error)
      if (errorMsg.includes('JSON.parse') || errorMsg.includes('unexpected character')) {
        return {
          id: sessionData.userId,
          username: sessionData.username || 'admin',
          email: sessionData.email || 'admin@empresa.com',
          nombre: sessionData.nombre || 'Admin',
          apellidos: sessionData.apellidos || 'Sistema',
          telefono: sessionData.telefono || '',
          activo: true,
          roles: (sessionData.roles || []).filter((r: string) => r !== 'admin'), // ante un error de BD, nunca admin
          permisos: {}
        }
      }
      return null
    }
    
    if (!usuario) return null

    // Obtener roles
    const { data: rolesData } = await supabase
      .from("usuarios_sistema_roles")
      .select(`
        roles (
          nombre
        )
      `)
      .eq("usuario_id", userId)

    const roles = rolesData?.map((r: any) => r.roles.nombre) || []
    logger.log("[getUsuarioActual] Roles cargados:", { userId, rolesData, roles })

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
          permisos[moduloNombre] = sumarPermiso(permisos[moduloNombre], permiso)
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
 * Guardia para acciones de servidor: exige sesión válida y permiso sobre el módulo.
 * Las acciones de servidor son endpoints públicos, así que no basta con que la página esté protegida.
 */
/** Perfil "solo conductor": tiene el rol conductor y ningún rol de gestión (admin u otros). */
export function esSoloConductor(roles: string[] | undefined | null): boolean {
  const r = roles || []
  return r.includes("conductor") && !r.includes("admin") && r.every((x) => x === "conductor" || x === "empleado")
}

/** Guardia del módulo Servicios: admin, conductores o quien tenga permiso de facturación/pedidos/informes. */
export async function exigirServicios(): Promise<{ ok: true; usuario: UsuarioSistema } | { ok: false; error: string }> {
  const usuario = await getUsuarioActual()
  if (!usuario) return { ok: false, error: "No autenticado" }
  if (usuario.roles?.includes("admin") || usuario.roles?.includes("conductor")) return { ok: true, usuario }
  const ok = ["facturacion", "pedidos", "informes"].some((m) => (usuario.permisos?.[m] as any)?.puede_ver)
  return ok ? { ok: true, usuario } : { ok: false, error: "No tienes permiso para esta acción" }
}

export async function exigirModulo(
  modulo: string | string[],
  tipo: "ver" | "crear" | "editar" | "eliminar" = "ver"
): Promise<{ ok: true; usuario: UsuarioSistema } | { ok: false; error: string }> {
  const usuario = await getUsuarioActual()
  if (!usuario) return { ok: false, error: "No autenticado" }
  if (usuario.roles?.includes("admin")) return { ok: true, usuario }
  // Un conductor solo puede usar el módulo Servicios (exigirServicios): nada más, ni siquiera si tiene permisos sueltos
  if (esSoloConductor(usuario.roles)) return { ok: false, error: "Tu perfil de conductor solo permite ver tus servicios" }

  const modulos = Array.isArray(modulo) ? modulo : [modulo]
  const permitido = modulos.some((m) => {
    const p: any = usuario.permisos?.[m]
    return tipo === "ver" ? p?.puede_ver : tipo === "crear" ? p?.puede_crear : tipo === "editar" ? p?.puede_editar : p?.puede_eliminar
  })
  return permitido ? { ok: true, usuario } : { ok: false, error: "No tienes permiso para esta acción" }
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
    logger.log("[verificarCredenciales] Buscando usuario:", username)
    
    // Buscar usuario
    const { data: usuario, error } = await supabase
      .from("usuarios_sistema")
      .select("*")
      .eq("username", username)
      .single()

    logger.log("[verificarCredenciales] Usuario encontrado:", usuario ? "SÍ" : "NO", error)

    if (error || !usuario) {
      logger.log("[verificarCredenciales] Error al buscar usuario:", error)
      return { success: false, error: "Usuario o contraseña incorrectos" }
    }

    if (!usuario.activo) {
      logger.log("[verificarCredenciales] Usuario desactivado")
      return { success: false, error: "Usuario desactivado" }
    }

    // Verificar contraseña
    logger.log("[verificarCredenciales] Hash en BD:", usuario.password_hash)
    logger.log("[verificarCredenciales] Contraseña ingresada:", password)
    
    const passwordValida = await bcrypt.compare(password, usuario.password_hash)
    
    logger.log("[verificarCredenciales] Contraseña válida:", passwordValida)
    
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
          nombre,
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
      .eq("usuario_id", usuario.id)

    const roles = rolesData?.map((r: any) => r.roles.nombre) || []

    // Construir permisos
    const permisos: Record<string, any> = {}
    rolesData?.forEach((item: any) => {
      item.roles?.permisos_modulos?.forEach((permiso: any) => {
        const moduloNombre = permiso.modulos?.nombre
        if (moduloNombre) {
          permisos[moduloNombre] = sumarPermiso(permisos[moduloNombre], permiso)
        }
      })
    })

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
        permisos,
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
export async function crearSesion(usuarioId: string, username: string, roles: string[], permisos?: Record<string, any>) {
  const sessionData = {
    userId: usuarioId,
    username,
    roles,
    permisos: permisos || {},
    timestamp: Date.now(),
  }

  ;(await cookies()).set("user_session", await signSession(sessionData), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || process.env.STUDIO_PREVIEW === "true",
    sameSite: process.env.STUDIO_PREVIEW === "true" ? "none" : "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 días
    path: "/",
  })
}

/**
 * Cerrar sesión
 */
export async function cerrarSesion() {
  try {
    const { registrarActividad } = await import("@/lib/registro-actividad")
    await registrarActividad({ tipo: "logout", resumen: "Cierre de sesión" })
  } catch {
    /* no bloquear el cierre */
  }
  ;(await cookies()).delete("user_session")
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


/* ---- Guardas para server actions: lanzan error si no se cumple (los server actions son invocables desde fuera de la UI) ---- */

/** Exige una sesión válida (cualquier rol). */
export async function asegurarSesion(): Promise<UsuarioSistema> {
  const u = await getUsuarioActual()
  if (!u) throw new Error("No autenticado")
  return u
}

/** Exige que el usuario sea administrador. */
export async function asegurarAdmin(): Promise<UsuarioSistema> {
  const u = await getUsuarioActual()
  if (!u) throw new Error("No autenticado")
  if (!u.roles?.includes("admin")) throw new Error("Solo administradores")
  return u
}

/** Exige permiso sobre un módulo (el administrador siempre pasa). */
export async function asegurarModulo(
  modulo: string | string[],
  tipo: "ver" | "crear" | "editar" | "eliminar" = "ver",
): Promise<UsuarioSistema> {
  const r = await exigirModulo(modulo, tipo)
  if (!r.ok) throw new Error(r.error)
  return r.usuario
}

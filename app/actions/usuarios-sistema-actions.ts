"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { getUsuarioActual, tienePermiso } from "@/lib/auth-helpers"

/**
 * Rol «Ad hoc»: en lugar de elegir un rol fijo, se eligen a mano los módulos que verá el usuario.
 * Se guarda como un rol propio de ese usuario (roles.nombre = "adhoc_<id del usuario>") con sus
 * permisos en permisos_modulos, así el resto de la app (menú, permisos) funciona sin cambios.
 * Estos roles no aparecen en la lista de roles para elegir.
 */
const PREFIJO_ADHOC = "adhoc_"
const esRolAdHoc = (nombre?: string | null) => String(nombre || "").startsWith(PREFIJO_ADHOC)
const nombreVisibleRol = (nombre?: string | null) => (esRolAdHoc(nombre) ? "ad hoc" : nombre)

export interface PermisoAdHoc {
  modulo_id: string
  puede_ver: boolean
  puede_crear: boolean
  puede_editar: boolean
  puede_eliminar: boolean
}

/** Crea o actualiza el rol ad hoc del usuario con los permisos dados. Devuelve el id del rol. */
async function guardarRolAdHoc(supabase: any, usuarioId: string, descripcion: string, permisos: PermisoAdHoc[]): Promise<string> {
  const nombre = PREFIJO_ADHOC + usuarioId
  let { data: rol } = await supabase.from("roles").select("id").eq("nombre", nombre).maybeSingle()
  if (!rol) {
    const { data: nuevo, error } = await supabase
      .from("roles")
      .insert({ nombre, descripcion: descripcion.slice(0, 500), activo: true })
      .select("id")
      .single()
    if (error) throw error
    rol = nuevo
  } else {
    await supabase.from("roles").update({ descripcion: descripcion.slice(0, 500), activo: true }).eq("id", rol.id)
  }

  const { error: errorBorrar } = await supabase.from("permisos_modulos").delete().eq("rol_id", rol.id)
  if (errorBorrar) throw errorBorrar

  const filas = permisos
    .filter((p) => p && typeof p.modulo_id === "string" && p.puede_ver)
    .map((p) => ({
      rol_id: rol.id,
      modulo_id: p.modulo_id,
      puede_ver: true,
      puede_crear: Boolean(p.puede_crear),
      puede_editar: Boolean(p.puede_editar),
      puede_eliminar: Boolean(p.puede_eliminar),
      solo_asignados: false,
    }))
  if (filas.length) {
    const { error } = await supabase.from("permisos_modulos").insert(filas)
    if (error) throw error
  }
  return rol.id
}

/** Borra el rol ad hoc del usuario, si lo tiene (al pasar a un rol normal o al eliminar el usuario). */
async function borrarRolAdHoc(supabase: any, usuarioId: string) {
  await supabase.from("roles").delete().eq("nombre", PREFIJO_ADHOC + usuarioId)
}

/** Módulos de la app que se pueden marcar en un rol ad hoc. */
export async function getModulosAdHoc() {
  const tieneAcceso = await tienePermiso("admin_usuarios", "ver")
  if (!tieneAcceso) return { success: false, error: "No tienes permisos para ver usuarios", data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Base de datos no disponible", data: [] as any[] }
  const { data, error } = await supabase
    .from("modulos")
    .select("id, nombre, nombre_display, orden")
    .eq("activo", true)
    .order("orden")
  if (error) return { success: false, error: error.message, data: [] as any[] }
  return { success: true, data: data || [] }
}

/** Permisos del rol ad hoc de un usuario (vacío si no tiene). */
export async function getPermisosAdHoc(usuarioId: string) {
  const tieneAcceso = await tienePermiso("admin_usuarios", "ver")
  if (!tieneAcceso) return { success: false, data: [] as PermisoAdHoc[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, data: [] as PermisoAdHoc[] }
  const { data: rol } = await supabase.from("roles").select("id").eq("nombre", PREFIJO_ADHOC + usuarioId).maybeSingle()
  if (!rol) return { success: true, data: [] as PermisoAdHoc[] }
  const { data } = await supabase
    .from("permisos_modulos")
    .select("modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar")
    .eq("rol_id", (rol as any).id)
  return { success: true, data: ((data as any[]) || []) as PermisoAdHoc[] }
}

/**
 * Obtener todos los usuarios del sistema
 */
export async function getUsuariosSistema() {
  // Verificar permisos
  const tieneAcceso = await tienePermiso("admin_usuarios", "ver")
  if (!tieneAcceso) {
    return { success: false, error: "No tienes permisos para ver usuarios" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    const { data: usuarios, error } = await supabase
      .from("usuarios_sistema")
      .select(`
        *,
        usuarios_sistema_roles (
          roles (
            id,
            nombre,
            descripcion
          )
        )
      `)
      .order("created_at", { ascending: false })

    if (error) throw error

    // Formatear respuesta
    const usuariosFormateados = usuarios?.map((u: any) => ({
      ...u,
      roles: u.usuarios_sistema_roles?.map((ur: any) => nombreVisibleRol(ur.roles?.nombre)).filter(Boolean) || [],
      usuarios_sistema_roles: undefined,
    }))

    return { success: true, data: usuariosFormateados }
  } catch (error: any) {
    registrarErrorServidor("[getUsuariosSistema] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Crear nuevo usuario del sistema
 */
export async function crearUsuarioSistema(datos: {
  username: string
  password: string
  email: string
  nombre: string
  apellidos: string
  telefono?: string
  rolesIds: string[]
  /** Si se envía, el usuario tendrá el rol «ad hoc» con estos módulos (y se ignoran rolesIds) */
  adHoc?: PermisoAdHoc[]
}) {
  // Verificar permisos
  const tieneAcceso = await tienePermiso("admin_usuarios", "crear")
  if (!tieneAcceso) {
    return { success: false, error: "No tienes permisos para crear usuarios" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    // Hash de la contraseña
    const passwordHash = await bcrypt.hash(datos.password, 10)

    // Crear usuario
    const { data: usuario, error: errorUsuario } = await supabase
      .from("usuarios_sistema")
      .insert({
        username: datos.username,
        password_hash: passwordHash,
        email: datos.email,
        nombre: datos.nombre,
        apellidos: datos.apellidos,
        telefono: datos.telefono,
        activo: true,
      })
      .select()
      .single()

    if (errorUsuario) throw errorUsuario

    // Rol ad hoc: se crea un rol propio con los módulos elegidos
    if (datos.adHoc) {
      if (!datos.adHoc.some((p) => p?.puede_ver)) {
        await supabase.from("usuarios_sistema").delete().eq("id", usuario.id)
        return { success: false, error: "Elige al menos un módulo para el rol ad hoc" }
      }
      const rolId = await guardarRolAdHoc(supabase, usuario.id, `Ad hoc: ${datos.nombre} ${datos.apellidos}`.trim(), datos.adHoc)
      datos.rolesIds = [rolId]
    }

    // Asignar roles
    if (datos.rolesIds.length > 0) {
      // Los rolesIds ya son los IDs, usar directamente
      const rolesParaInsertar = datos.rolesIds.map((rolId) => ({
        usuario_id: usuario.id,
        rol_id: rolId,
      }))

      const { error: errorRoles } = await supabase
        .from("usuarios_sistema_roles")
        .insert(rolesParaInsertar)

      if (errorRoles) throw errorRoles
    }

    revalidatePath("/admin/usuarios")
    return { success: true, data: usuario }
  } catch (error: any) {
    registrarErrorServidor("[crearUsuarioSistema] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Obtener un usuario del sistema por ID
 */
export async function getUsuarioSistemaById(id: string) {
  // Verificar permisos
  const tieneAcceso = await tienePermiso("admin_usuarios", "ver")
  if (!tieneAcceso) {
    return { success: false, error: "No tienes permisos para ver usuarios" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    const { data: usuario, error } = await supabase
      .from("usuarios_sistema")
      .select(`
        *,
        usuarios_sistema_roles (
          roles (
            id,
            nombre,
            descripcion
          )
        )
      `)
      .eq("id", id)
      .single()

    if (error) throw error

    // Formatear respuesta
    const usuarioFormateado = {
      ...usuario,
      roles: usuario.usuarios_sistema_roles?.map((ur: any) => nombreVisibleRol(ur.roles?.nombre)).filter(Boolean) || [],
      usuarios_sistema_roles: undefined,
    }

    return { success: true, data: usuarioFormateado }
  } catch (error: any) {
    registrarErrorServidor("[getUsuarioSistemaById] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Actualizar usuario del sistema
 */
export async function actualizarUsuarioSistema(
  usuarioId: string,
  datos: {
    username?: string
    email?: string
    nombre?: string
    apellidos?: string
    telefono?: string
    activo?: boolean
    password?: string
    rolesIds?: string[]
    /** Si se envía, el usuario pasa a tener el rol «ad hoc» con estos módulos (y se ignoran rolesIds) */
    adHoc?: PermisoAdHoc[]
  }
) {
  // Verificar permisos
  const tieneAcceso = await tienePermiso("admin_usuarios", "editar")
  if (!tieneAcceso) {
    return { success: false, error: "No tienes permisos para editar usuarios" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    const datosActualizacion: any = {}

    if (datos.username) datosActualizacion.username = datos.username
    if (datos.email) datosActualizacion.email = datos.email
    if (datos.nombre) datosActualizacion.nombre = datos.nombre
    if (datos.apellidos) datosActualizacion.apellidos = datos.apellidos
    if (datos.telefono !== undefined) datosActualizacion.telefono = datos.telefono
    if (datos.activo !== undefined) datosActualizacion.activo = datos.activo

    // Si hay nueva contraseña
    if (datos.password) {
      datosActualizacion.password_hash = await bcrypt.hash(datos.password, 10)
    }

    // Actualizar usuario
    const { data: usuario, error: errorUsuario } = await supabase
      .from("usuarios_sistema")
      .update(datosActualizacion)
      .eq("id", usuarioId)
      .select()
      .single()

    if (errorUsuario) throw errorUsuario

    // Rol ad hoc: crear o actualizar su rol propio con los módulos elegidos
    if (datos.adHoc) {
      if (!datos.adHoc.some((p) => p?.puede_ver)) {
        return { success: false, error: "Elige al menos un módulo para el rol ad hoc" }
      }
      const desc = `Ad hoc: ${usuario.nombre || ""} ${usuario.apellidos || ""}`.trim()
      datos.rolesIds = [await guardarRolAdHoc(supabase, usuarioId, desc, datos.adHoc)]
    }

    // Actualizar roles si se proporcionan
    if (datos.rolesIds) {
      // Eliminar roles actuales
      await supabase
        .from("usuarios_sistema_roles")
        .delete()
        .eq("usuario_id", usuarioId)

      // Insertar nuevos roles
      if (datos.rolesIds.length > 0) {
        const rolesParaInsertar = datos.rolesIds.map((rolId) => ({
          usuario_id: usuarioId,
          rol_id: rolId,
        }))

        const { error: errorRoles } = await supabase
          .from("usuarios_sistema_roles")
          .insert(rolesParaInsertar)

        if (errorRoles) throw errorRoles
      }
      // Si pasa de ad hoc a un rol normal, su rol ad hoc ya no sirve
      if (!datos.adHoc) await borrarRolAdHoc(supabase, usuarioId)
    }

    revalidatePath("/admin/usuarios")
    return { success: true, data: usuario }
  } catch (error: any) {
    registrarErrorServidor("[actualizarUsuarioSistema] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Eliminar usuario del sistema
 */
export async function eliminarUsuarioSistema(usuarioId: string) {
  // Verificar permisos
  const tieneAcceso = await tienePermiso("admin_usuarios", "eliminar")
  if (!tieneAcceso) {
    return { success: false, error: "No tienes permisos para eliminar usuarios" }
  }

  // No permitir eliminar al usuario actual
  const usuarioActual = await getUsuarioActual()
  if (usuarioActual?.id === usuarioId) {
    return { success: false, error: "No puedes eliminarte a ti mismo" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    const { error } = await supabase
      .from("usuarios_sistema")
      .delete()
      .eq("id", usuarioId)

    if (error) throw error
    await borrarRolAdHoc(supabase, usuarioId)

    revalidatePath("/admin/usuarios")
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[eliminarUsuarioSistema] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Obtener todos los roles disponibles
 */
export async function getRoles() {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    const { data: roles, error } = await supabase
      .from("roles")
      .select("*")
      .eq("activo", true)
      .order("nombre")

    if (error) throw error

    return { success: true, data: (roles || []).filter((r: any) => !esRolAdHoc(r.nombre)) }
  } catch (error: any) {
    registrarErrorServidor("[getRoles] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Obtener permisos de un rol
 */
export async function getPermisosRol(rolId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Base de datos no disponible" }
  }

  try {
    const { data: permisos, error } = await supabase
      .from("permisos_modulos")
      .select(`
        *,
        modulos (
          id,
          nombre,
          nombre_display
        )
      `)
      .eq("rol_id", rolId)

    if (error) throw error

    return { success: true, data: permisos }
  } catch (error: any) {
    registrarErrorServidor("[getPermisosRol] Error:", error)
    return { success: false, error: error.message }
  }
}

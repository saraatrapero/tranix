"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { getUsuarioActual, tienePermiso } from "@/lib/auth-helpers"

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
      roles: u.usuarios_sistema_roles?.map((ur: any) => ur.roles?.nombre).filter(Boolean) || [],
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
      roles: usuario.usuarios_sistema_roles?.map((ur: any) => ur.roles?.nombre).filter(Boolean) || [],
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

    return { success: true, data: roles }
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

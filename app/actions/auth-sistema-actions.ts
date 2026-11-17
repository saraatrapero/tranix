"use server"

import { verificarCredenciales, crearSesion, cerrarSesion, getUsuarioActual } from "@/lib/auth-helpers"
import { redirect } from "next/navigation"

/**
 * Obtener usuario actual (para componentes cliente)
 */
export async function getCurrentUserAction() {
  const usuario = await getUsuarioActual()
  return usuario
}

/**
 * Acción de login
 */
export async function loginAction(username: string, password: string) {
  if (!username || !password) {
    return { success: false, error: "Usuario y contraseña son requeridos" }
  }

  const resultado = await verificarCredenciales(username, password)

  if (resultado.success && resultado.usuario) {
    // Crear sesión con roles y permisos
    await crearSesion(
      resultado.usuario.id, 
      resultado.usuario.username, 
      resultado.usuario.roles,
      resultado.usuario.permisos
    )
    
    return { success: true }
  }

  return { success: false, error: resultado.error }
}

/**
 * Acción de logout
 */
export async function logoutAction() {
  await cerrarSesion()
  return { success: true }
}

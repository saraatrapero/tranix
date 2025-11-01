"use server"

import { verificarCredenciales, crearSesion, cerrarSesion } from "@/lib/auth-helpers"
import { redirect } from "next/navigation"

/**
 * Acción de login
 */
export async function loginAction(username: string, password: string) {
  if (!username || !password) {
    return { success: false, error: "Usuario y contraseña son requeridos" }
  }

  const resultado = await verificarCredenciales(username, password)

  if (resultado.success && resultado.usuario) {
    // Crear sesión
    crearSesion(resultado.usuario.id, resultado.usuario.username, resultado.usuario.roles)
    
    return { success: true }
  }

  return { success: false, error: resultado.error }
}

/**
 * Acción de logout
 */
export async function logoutAction() {
  cerrarSesion()
  redirect("/login")
}

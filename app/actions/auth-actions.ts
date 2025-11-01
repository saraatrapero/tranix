"use server"

import { getCurrentUserSimple, logoutSimple } from "./auth-simple-actions"

export async function getCurrentUser() {
  // Usar sistema simple de autenticación basado en cookies
  return await getCurrentUserSimple()
}

export async function checkUserRole(allowedRoles: string[]) {
  const userResult = await getCurrentUser()

  if (!userResult.success || !userResult.data) {
    return { success: false, hasAccess: false, error: "Usuario no autenticado" }
  }

  const hasAccess = allowedRoles.includes(userResult.data.role)

  return {
    success: true,
    hasAccess,
    role: userResult.data.role,
    user: userResult.data,
  }
}

export async function signOut() {
  return await logoutSimple()
}

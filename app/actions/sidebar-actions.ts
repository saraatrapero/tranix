"use server"

import { getModulosAccesibles, getUsuarioActual } from "@/lib/auth-helpers"

/**
 * Obtener módulos del sidebar para el usuario actual
 */
export async function getModulosSidebar() {
  const usuario = await getUsuarioActual()
  if (!usuario) {
    return { success: false, data: [] }
  }

  const modulos = await getModulosAccesibles()

  return {
    success: true,
    data: modulos,
    usuario: {
      nombre: usuario.nombre,
      apellidos: usuario.apellidos,
      email: usuario.email,
      roles: usuario.roles,
    },
  }
}

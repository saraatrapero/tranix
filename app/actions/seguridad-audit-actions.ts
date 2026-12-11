"use server"

import bcrypt from "bcryptjs"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"

export type NivelHallazgo = "critico" | "aviso" | "info"
export interface HallazgoSeguridad {
  nivel: NivelHallazgo
  titulo: string
  detalle: string
}
export interface InformeSeguridad {
  generado: string
  resumen: Record<NivelHallazgo, number>
  hallazgos: HallazgoSeguridad[]
}

const CLAVES_DEBILES = ["admin123", "admin", "123456", "12345678", "password", "1234", "tranix", "tranix123", "contraseña", "qwerty"]

/**
 * Agente de seguridad (solo lectura, solo admin). Revisa la configuración del
 * servidor y las cuentas de usuario. Nunca devuelve secretos ni hashes.
 */
export async function ejecutarAuditoriaSeguridad(): Promise<{ success: boolean; data?: InformeSeguridad; error?: string }> {
  const u = await getUsuarioActual()
  if (!u || !u.activo || !u.roles?.includes("admin")) return { success: false, error: "Requiere rol admin" }

  const h: HallazgoSeguridad[] = []
  const add = (nivel: NivelHallazgo, titulo: string, detalle: string) => h.push({ nivel, titulo, detalle })
  const env = process.env

  // --- Configuración ---
  if (!env.SESSION_SECRET) add("critico", "Falta SESSION_SECRET", "Las sesiones se firman con la clave de servicio de Supabase. Define SESSION_SECRET (≥32 caracteres aleatorios).")
  else if (env.SESSION_SECRET.length < 32) add("aviso", "SESSION_SECRET corto", "Usa al menos 32 caracteres aleatorios.")
  if (!env.CRON_SECRET) add("aviso", "Falta CRON_SECRET", "Las tareas programadas (copias, facturas recurrentes) serán rechazadas.")
  else if (env.CRON_SECRET.length < 16) add("aviso", "CRON_SECRET corto", "Usa al menos 16 caracteres.")
  if (env.SKIP_AUTH === "true") add("critico", "SKIP_AUTH activo", "La autenticación está desactivada. Debe ser false o no existir.")
  if (env.DEVELOPMENT_MODE === "true") add("critico", "DEVELOPMENT_MODE activo", "Debe ser false o no existir en producción.")
  if (env.ALLOW_DEMO_LOGIN === "true") add("critico", "Login de demostración activo", "Permite entrar con credenciales de demo. Desactiva ALLOW_DEMO_LOGIN.")
  if (!shouldUseSupabase()) add("aviso", "Modo demo de datos", "La app usa datos de ejemplo en vez de Supabase.")
  if (!env.RESEND_API_KEY) add("info", "Email no configurado", "Sin RESEND_API_KEY no se envían facturas, albaranes ni recordatorios.")
  if (!env.GEMINI_API_KEY) add("info", "IA no configurada", "Sin GEMINI_API_KEY los asistentes de presupuestos y catálogo no funcionan.")

  // --- Cuentas ---
  const supabase = createAdminClient()
  if (!supabase) {
    add("aviso", "Base de datos no disponible", "No se pudieron revisar las cuentas de usuario.")
  } else {
    const { data, error } = await supabase
      .from("usuarios_sistema")
      .select("id, nombre, email, activo, password_hash, usuarios_sistema_roles ( roles ( nombre ) )")
    if (error) {
      add("aviso", "No se pudieron leer los usuarios", "Revisa la tabla usuarios_sistema.")
    } else {
      const usuarios = (data as any[]) || []
      const activos = usuarios.filter((x) => x.activo)
      const admins = activos.filter((x) => (x.usuarios_sistema_roles || []).some((r: any) => r.roles?.nombre === "admin"))
      if (admins.length === 0) add("critico", "No hay administradores activos", "Nadie podría gestionar la app.")
      if (admins.length > 3) add("aviso", "Muchos administradores", `Hay ${admins.length} cuentas admin activas. Reduce a las imprescindibles.`)
      for (const x of activos) {
        const etiqueta = x.nombre || x.email || x.id
        if (!x.password_hash) {
          add("critico", "Cuenta sin contraseña", `${etiqueta} no tiene contraseña definida.`)
          continue
        }
        for (const clave of CLAVES_DEBILES) {
          if (await bcrypt.compare(clave, x.password_hash)) {
            add("critico", "Contraseña débil", `${etiqueta} usa una contraseña de la lista de claves habituales. Cámbiala ya.`)
            break
          }
        }
        if (!(x.usuarios_sistema_roles || []).length) add("info", "Usuario sin rol", `${etiqueta} está activo pero no tiene ningún rol asignado.`)
      }
    }
  }

  if (h.length === 0) add("info", "Sin hallazgos", "No se han detectado problemas en esta revisión.")
  const orden: Record<NivelHallazgo, number> = { critico: 0, aviso: 1, info: 2 }
  h.sort((a, b) => orden[a.nivel] - orden[b.nivel])
  const resumen = { critico: 0, aviso: 0, info: 0 }
  h.forEach((x) => resumen[x.nivel]++)
  return { success: true, data: { generado: new Date().toISOString(), resumen, hallazgos: h } }
}

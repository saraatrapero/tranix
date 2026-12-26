"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"

export interface ErrorApp {
  id: string
  creado_en: string
  origen: string | null
  mensaje: string
  revisado: boolean
}

async function esAdmin() {
  const u = await getUsuarioActual()
  return Boolean(u?.roles?.includes("admin"))
}

/** Últimos errores del servidor (solo administradores). */
export async function getErroresRecientes(soloPendientes = true): Promise<{ success: boolean; error?: string; errores: ErrorApp[]; pendientes24h: number }> {
  if (!(await esAdmin())) return { success: false, error: "Solo administradores", errores: [], pendientes24h: 0 }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", errores: [], pendientes24h: 0 }
  let q = supabase.from("errores_app").select("id, creado_en, origen, mensaje, revisado").order("creado_en", { ascending: false }).limit(100)
  if (soloPendientes) q = q.eq("revisado", false)
  const { data, error } = await q
  if (error) {
    const falta = error.code === "42P01" || /does not exist|schema cache|Could not find the table/i.test(error.message || "")
    return { success: false, error: falta ? "Falta crear la tabla: ejecuta scripts/76-errores-app.sql en Supabase." : error.message, errores: [], pendientes24h: 0 }
  }
  const hace24 = Date.now() - 24 * 3600 * 1000
  const errores = (data as ErrorApp[]) || []
  return { success: true, errores, pendientes24h: errores.filter((e) => !e.revisado && Date.parse(e.creado_en) > hace24).length }
}

export async function marcarErroresRevisados(ids: string[] | "todos"): Promise<{ success: boolean }> {
  if (!(await esAdmin())) return { success: false }
  const supabase = createAdminClient()
  if (!supabase) return { success: false }
  const q = supabase.from("errores_app").update({ revisado: true })
  const { error } = ids === "todos" ? await q.eq("revisado", false) : await q.in("id", ids.slice(0, 500))
  return { success: !error }
}

"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { ESTADOS, normalizarEmpresa, normalizarLicitacion, type DatosEmpresa, type Licitacion } from "@/lib/licitaciones"

const MSG_TABLA = "Falta crear las tablas de Licitaciones: ejecuta scripts/77-licitaciones.sql en Supabase."
const msg = (e: any, otro: string) =>
  e?.code === "42P01" || /does not exist|schema cache|Could not find the table/i.test(String(e?.message || "")) ? MSG_TABLA : otro

export interface FilaLicitacion {
  id: string
  datos: Licitacion | null
  estado: string
  notas: string | null
}

/** Licitaciones guardadas en la app: las leídas de un pliego y los estados de las que trae el agente. */
export async function getLicitaciones(): Promise<{ success: boolean; error?: string; data: FilaLicitacion[] }> {
  const auth = await exigirModulo("clientes", "ver")
  if (!auth.ok) return { success: false, error: auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] }
  const { data, error } = await supabase.from("licitaciones").select("id, datos, estado, notas")
  if (error) return { success: false, error: msg(error, "No se pudieron cargar las licitaciones"), data: [] }
  return {
    success: true,
    data: (data || []).map((f: any) => ({ ...f, datos: f.datos ? normalizarLicitacion({ ...f.datos, id: f.id }) : null })),
  }
}

export async function guardarLicitacion(l: Licitacion) {
  const auth = await exigirModulo("clientes", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const datos = normalizarLicitacion(l)
  if (!datos.id || !datos.objeto) return { success: false, error: "Falta el objeto de la licitación" }
  const { error } = await supabase
    .from("licitaciones")
    .upsert({ id: datos.id, datos, usuario: auth.usuario.nombre || auth.usuario.email || null, updated_at: new Date().toISOString() })
  return error ? { success: false, error: msg(error, "No se pudo guardar la licitación") } : { success: true }
}

export async function guardarSeguimiento(id: string, estado: string, notas: string) {
  const auth = await exigirModulo("clientes", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  if (typeof id !== "string" || !id || id.length > 150 || !Object.hasOwn(ESTADOS, estado)) return { success: false, error: "Datos no válidos" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase
    .from("licitaciones")
    .upsert({ id, estado, notas: String(notas || "").slice(0, 5000), updated_at: new Date().toISOString() })
  return error ? { success: false, error: msg(error, "No se pudo guardar") } : { success: true }
}

/** Datos comunes para los documentos. Incluyen DNI y cuenta: exigen permiso de Configuración. */
export async function getEmpresaLicitaciones(): Promise<{ success: boolean; error?: string; data: DatosEmpresa }> {
  const auth = await exigirModulo("configuracion", "ver")
  if (!auth.ok) return { success: false, error: "Los datos de la empresa solo los ve quien tiene permiso de Configuración", data: {} }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: {} }
  const { data, error } = await supabase.from("licitaciones_empresa").select("datos").eq("id", 1).maybeSingle()
  if (error) return { success: false, error: msg(error, "No se pudieron cargar los datos de la empresa"), data: {} }
  if (data) return { success: true, data: normalizarEmpresa((data as any).datos) }
  // Primera vez: se propone lo que ya está en Configuración
  const { data: c } = await supabase.from("configuracion_empresa").select("nombre_empresa, nif, direccion, telefono, email").limit(1).maybeSingle()
  const e = (c || {}) as any
  return {
    success: true,
    data: normalizarEmpresa({ razon_social: e.nombre_empresa, nif: e.nif, domicilio: e.direccion, telefono: e.telefono, email: e.email, email_notificaciones: e.email }),
  }
}

export async function guardarEmpresaLicitaciones(datos: DatosEmpresa) {
  const auth = await exigirModulo("configuracion", "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase
    .from("licitaciones_empresa")
    .upsert({ id: 1, datos: normalizarEmpresa(datos), updated_at: new Date().toISOString() })
  return error ? { success: false, error: msg(error, "No se pudieron guardar los datos") } : { success: true }
}

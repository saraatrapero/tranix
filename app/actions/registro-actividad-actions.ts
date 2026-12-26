"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"

export interface FilaActividad {
  id: string
  creado_en: string
  tipo: string
  usuario_id: string | null
  username: string | null
  usuario_nombre: string | null
  roles: string[] | null
  tabla: string | null
  registro_id: string | null
  resumen: string | null
  cambios: any
  ip: string | null
  user_agent: string | null
}

export interface FiltrosActividad {
  /** AAAA-MM-DD (hora de Madrid) */
  desde?: string
  hasta?: string
  usuarioId?: string
  /** accesos | ediciones | todo */
  grupo?: "accesos" | "ediciones" | "todo"
  busqueda?: string
  ocultarSistema?: boolean
  pagina?: number
}

const TAM_PAGINA = 100

async function exigirAdmin() {
  const u = await getUsuarioActual()
  if (!u || !u.activo || !u.roles?.includes("admin")) return null
  return u
}

/** Instante UTC (ISO) en el que empieza el día `d` (AAAA-MM-DD) en hora de Madrid. */
function inicioDiaMadrid(d: string, sumarDias = 0): string {
  const [y, m, dia] = d.split("-").map(Number)
  const base = Date.UTC(y, m - 1, dia + sumarDias, 0, 0, 0)
  // Desfase de Madrid en esa fecha (+1/+2 h): se compara la hora local con la UTC
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    hour12: false,
  }).format(new Date(base + 12 * 3600_000))
  const horaMadridAMediodiaUTC = Number(partes) // 13 o 14
  const offset = horaMadridAMediodiaUTC - 12
  return new Date(base - offset * 3600_000).toISOString()
}

function hoyMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
}

/**
 * Nombre y usuario ACTUALES de cada cuenta (de usuarios_sistema).
 * El registro guarda el nombre que tenía la sesión al iniciarla; si la cuenta se renombró después,
 * se mostraría el nombre antiguo. Por eso al leer se sustituye por el actual.
 */
async function nombresActuales(admin: any, ids: string[]): Promise<Map<string, { nombre: string; username: string | null }>> {
  const mapa = new Map<string, { nombre: string; username: string | null }>()
  const unicos = [...new Set(ids.filter(Boolean))]
  if (!unicos.length) return mapa
  const { data } = await admin.from("usuarios_sistema").select("id, username, nombre, apellidos").in("id", unicos)
  for (const u of (data as any[]) || []) {
    mapa.set(u.id, { nombre: [u.nombre, u.apellidos].filter(Boolean).join(" ").trim() || u.username || "", username: u.username || null })
  }
  return mapa
}

export async function getRegistroActividad(
  f: FiltrosActividad,
): Promise<{ success: boolean; data?: FilaActividad[]; hayMas?: boolean; error?: string }> {
  if (!(await exigirAdmin())) return { success: false, error: "Solo los administradores pueden ver el registro de actividad" }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Supabase no configurado" }

  const pagina = Math.max(0, f.pagina ?? 0)
  let q = admin
    .from("registro_actividad")
    .select("*")
    .order("creado_en", { ascending: false })
    .range(pagina * TAM_PAGINA, pagina * TAM_PAGINA + TAM_PAGINA) // +1 fila para saber si hay más

  const desde = f.desde || hoyMadrid()
  q = q.gte("creado_en", inicioDiaMadrid(desde))
  if (f.hasta || f.desde) q = q.lt("creado_en", inicioDiaMadrid(f.hasta || desde, 1))
  if (f.usuarioId) q = q.eq("usuario_id", f.usuarioId)
  if (f.grupo === "accesos") q = q.in("tipo", ["login", "login_fallido", "logout"])
  if (f.grupo === "ediciones") q = q.in("tipo", ["crear", "editar", "eliminar"])
  if (f.ocultarSistema) q = q.or("usuario_id.not.is.null,tipo.eq.login_fallido")
  if (f.busqueda?.trim()) {
    const t = f.busqueda.trim().replace(/[%,()]/g, " ")
    // Buscar también por el nombre actual de la cuenta (aunque el registro guarde uno antiguo)
    const { data: coinciden } = await admin
      .from("usuarios_sistema")
      .select("id")
      .or(`username.ilike.%${t}%,nombre.ilike.%${t}%,apellidos.ilike.%${t}%`)
      .limit(50)
    const ids = ((coinciden as any[]) || []).map((u) => u.id).filter((id) => /^[0-9a-f-]{36}$/i.test(String(id)))
    q = q.or(
      `tabla.ilike.%${t}%,registro_id.ilike.%${t}%,username.ilike.%${t}%,usuario_nombre.ilike.%${t}%,resumen.ilike.%${t}%` +
        (ids.length ? `,usuario_id.in.(${ids.join(",")})` : ""),
    )
  }

  const { data, error } = await q
  if (error) {
    const msg = /registro_actividad/.test(error.message || "") && /exist|relation|schema cache/i.test(error.message || "")
      ? "Falta crear la tabla: ejecuta el script 66-registro-actividad.sql en Supabase"
      : error.message
    return { success: false, error: msg }
  }
  const filas = (data || []) as FilaActividad[]
  const actuales = await nombresActuales(admin, filas.map((r) => r.usuario_id || ""))
  for (const r of filas) {
    const a = r.usuario_id ? actuales.get(r.usuario_id) : undefined
    if (a) {
      r.usuario_nombre = a.nombre || r.usuario_nombre
      r.username = a.username || r.username
    }
  }
  return { success: true, data: filas.slice(0, TAM_PAGINA), hayMas: filas.length > TAM_PAGINA }
}

export interface ResumenAcceso {
  usuario_id: string
  nombre: string
  username: string | null
  primerAcceso: string
  ultimoAcceso: string
  accesos: number
  ediciones: number
}

/** Quién ha entrado en el día indicado (hora de Madrid): primer/último acceso y nº de accesos y ediciones. */
export async function getResumenAccesos(dia?: string): Promise<{ success: boolean; data?: ResumenAcceso[]; error?: string }> {
  if (!(await exigirAdmin())) return { success: false, error: "Solo los administradores pueden ver el registro de actividad" }
  const admin = createAdminClient()
  if (!admin) return { success: false, error: "Supabase no configurado" }
  const d = dia || hoyMadrid()
  const { data, error } = await admin
    .from("registro_actividad")
    .select("creado_en, tipo, usuario_id, username, usuario_nombre")
    .gte("creado_en", inicioDiaMadrid(d))
    .lt("creado_en", inicioDiaMadrid(d, 1))
    .not("usuario_id", "is", null)
    .order("creado_en", { ascending: true })
    .limit(5000)
  if (error) return { success: false, error: error.message }

  const mapa = new Map<string, ResumenAcceso>()
  for (const r of (data as any[]) || []) {
    let x = mapa.get(r.usuario_id)
    if (!x) {
      x = { usuario_id: r.usuario_id, nombre: r.usuario_nombre || r.username || "—", username: r.username, primerAcceso: "", ultimoAcceso: "", accesos: 0, ediciones: 0 }
      mapa.set(r.usuario_id, x)
    }
    if (r.tipo === "login") {
      x.accesos++
      if (!x.primerAcceso) x.primerAcceso = r.creado_en
      x.ultimoAcceso = r.creado_en
    } else if (["crear", "editar", "eliminar"].includes(r.tipo)) x.ediciones++
  }
  const actuales = await nombresActuales(admin, Array.from(mapa.keys()))
  for (const x of mapa.values()) {
    const a = actuales.get(x.usuario_id)
    if (a) {
      x.nombre = a.nombre || x.nombre
      x.username = a.username || x.username
    }
  }
  return { success: true, data: Array.from(mapa.values()).sort((a, b) => (a.primerAcceso || "~").localeCompare(b.primerAcceso || "~")) }
}

export async function getUsuariosParaFiltro(): Promise<{ id: string; nombre: string }[]> {
  if (!(await exigirAdmin())) return []
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin.from("usuarios_sistema").select("id, username, nombre, apellidos").order("nombre")
  return ((data as any[]) || []).map((u) => ({
    id: u.id,
    nombre: [u.nombre, u.apellidos].filter(Boolean).join(" ").trim() || u.username,
  }))
}

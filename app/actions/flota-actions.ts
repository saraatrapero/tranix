"use server"

import { getUsuarioActual } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { generarJSON, iaConfigurada } from "@/lib/ai"
import { cargarConfig, CONFIG_DEFECTO, evaluarFlota, direccionDeServicio } from "@/lib/gps/motor"
import { tokenSeguimientoEnvio } from "@/lib/session"
import { hoyMadrid, resumirRuta, type PuntoGps, type ParadaGps } from "@/lib/gps/geo"

export interface Vehiculo {
  id: string
  matricula: string
  alias: string | null
  tipo: string | null
  marca: string | null
  modelo: string | null
  conductor_id: string | null
  conductor: string
  gps_dispositivo_id: string | null
  activo: boolean
  notas: string | null
}

export interface VehiculoEnVivo extends Vehiculo {
  pos: { ts: string; lat: number; lng: number; velocidad_kmh: number | null; rumbo: number | null; encendido: boolean | null; bateria: number | null } | null
  /** moviendo | parado | sin_senal | sin_datos */
  estado: "moviendo" | "parado" | "sin_senal" | "sin_datos"
  edad_min: number | null
  alertas: number
  servicios: ServicioSeguimiento[]
}

export interface ServicioSeguimiento {
  albaran_id: string
  numero: string
  cliente: string
  direccion: string
  horario: string
  estado_albaran: string
  firmado: boolean
  estado_gps: string
  eta: string | null
  distancia_m: number | null
  llegada_real: string | null
  dest: { lat: number; lng: number } | null
}

export interface Alerta {
  id: string
  creado_en: string
  vehiculo_id: string | null
  vehiculo: string
  albaran_id: string | null
  tipo: string
  severidad: string
  mensaje: string
  atendida: boolean
}

const MSG_ADMIN = "La flota GPS es solo para administradores."

/** La flota GPS es exclusiva del administrador (ver y editar). Lanza error si no lo es. */
async function exigirAdmin(): Promise<void> {
  const u = await getUsuarioActual()
  if (!u || !u.roles?.includes("admin")) throw new Error(MSG_ADMIN)
}
async function esAdmin(): Promise<boolean> {
  const u = await getUsuarioActual()
  return !!u && !!u.roles?.includes("admin")
}
const HECHOS = ["entregado", "facturado", "completado", "recogido", "cancelado", "anulado"]

const nombreUsuario = (u: any) => (u ? `${u.nombre || ""} ${u.apellidos || ""}`.trim() || u.username || "" : "")

export async function listarConductores(): Promise<{ id: string; nombre: string }[]> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return []
  const { data } = await sb
    .from("usuarios_sistema")
    .select("id, nombre, apellidos, username, activo, usuarios_sistema_roles!inner(roles!inner(nombre))")
    .eq("usuarios_sistema_roles.roles.nombre", "conductor")
  return ((data as any[]) || []).filter((u) => u.activo !== false).map((u) => ({ id: u.id, nombre: nombreUsuario(u) }))
}

async function cargarVehiculos(sb: NonNullable<ReturnType<typeof createAdminClient>>, soloActivos = false): Promise<Vehiculo[]> {
  let q = sb.from("vehiculos").select("*").order("matricula")
  if (soloActivos) q = q.eq("activo", true)
  const { data } = await q
  const lista = (data as any[]) || []
  const ids = [...new Set(lista.map((v) => v.conductor_id).filter(Boolean))]
  const { data: us } = ids.length ? await sb.from("usuarios_sistema").select("id, nombre, apellidos, username").in("id", ids) : { data: [] as any[] }
  const m = new Map<string, any>(((us as any[]) || []).map((u) => [u.id, u]))
  return lista.map((v) => ({ ...v, conductor: nombreUsuario(m.get(v.conductor_id)) }))
}

export async function listarVehiculos(): Promise<{ vehiculos: Vehiculo[]; error?: string }> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { vehiculos: [], error: "Supabase no configurado" }
  const { data, error } = await sb.from("vehiculos").select("id").limit(1)
  if (error) return { vehiculos: [], error: "Falta ejecutar el script 68-flota-gps.sql en Supabase." }
  void data
  return { vehiculos: await cargarVehiculos(sb) }
}

export async function guardarVehiculo(v: {
  id?: string
  matricula: string
  alias?: string
  tipo?: string
  marca?: string
  modelo?: string
  conductor_id?: string | null
  gps_dispositivo_id?: string
  activo?: boolean
  notas?: string
}): Promise<{ success: boolean; error?: string }> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { success: false, error: "Supabase no configurado" }
  const matricula = v.matricula.trim().toUpperCase().replace(/\s+/g, "")
  if (!matricula) return { success: false, error: "La matrícula es obligatoria" }
  const fila = {
    matricula,
    alias: v.alias?.trim() || null,
    tipo: v.tipo?.trim() || null,
    marca: v.marca?.trim() || null,
    modelo: v.modelo?.trim() || null,
    conductor_id: v.conductor_id || null,
    gps_dispositivo_id: v.gps_dispositivo_id?.trim() || null,
    activo: v.activo !== false,
    notas: v.notas?.trim() || null,
  }
  const { error } = v.id ? await sb.from("vehiculos").update(fila).eq("id", v.id) : await sb.from("vehiculos").insert(fila)
  if (error) {
    if (String(error.message).includes("duplicate")) return { success: false, error: "Ya existe un vehículo con esa matrícula o ese identificador de baliza." }
    return { success: false, error: "No se pudo guardar el vehículo" }
  }
  return { success: true }
}

export async function eliminarVehiculo(id: string): Promise<{ success: boolean; error?: string }> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { success: false, error: "Supabase no configurado" }
  const { error } = await sb.from("vehiculos").delete().eq("id", id)
  return error ? { success: false, error: "No se pudo eliminar" } : { success: true }
}

/** Servicios de hoy (o de un día) por conductor, con su seguimiento GPS. */
async function serviciosSeguimiento(sb: NonNullable<ReturnType<typeof createAdminClient>>, conductorIds: string[], dia: string): Promise<Map<string, ServicioSeguimiento[]>> {
  const out = new Map<string, ServicioSeguimiento[]>()
  if (!conductorIds.length) return out
  const { data } = await sb.from("albaranes").select("*, pedido:pedidos(*)").in("responsable_entrega", conductorIds).eq("fecha_entrega", dia)
  const albs = ((data as any[]) || []).filter((a) => !["cancelado", "anulado"].includes(String(a.estado || "").toLowerCase()))
  const { data: etas } = albs.length ? await sb.from("gps_eta").select("*").in("albaran_id", albs.map((a) => a.id)) : { data: [] as any[] }
  const em = new Map<string, any>(((etas as any[]) || []).map((e) => [e.albaran_id, e]))
  for (const a of albs) {
    const p = a.pedido || {}
    const e = em.get(a.id)
    const firmado = !!a.firma_cliente
    const hecho = firmado || HECHOS.includes(String(a.estado || "").toLowerCase())
    const s: ServicioSeguimiento = {
      albaran_id: a.id,
      numero: a.numero_albaran || "",
      cliente: p.cliente_nombre || p.nombre_evento || "Cliente",
      direccion: direccionDeServicio(a, p),
      horario: String(p.horario_entrega || "").slice(0, 5),
      estado_albaran: a.estado || "pendiente",
      firmado,
      estado_gps: hecho ? "completado" : e?.estado || "pendiente",
      eta: e?.eta || null,
      distancia_m: e?.distancia_m ?? null,
      llegada_real: e?.llegada_real || null,
      dest: e?.dest_lat != null ? { lat: e.dest_lat, lng: e.dest_lng } : null,
    }
    const l = out.get(a.responsable_entrega) || []
    l.push(s)
    out.set(a.responsable_entrega, l)
  }
  for (const l of out.values()) l.sort((x, y) => x.horario.localeCompare(y.horario))
  return out
}

export async function getFlotaEstado(): Promise<{ vehiculos: VehiculoEnVivo[]; pendientes: number; error?: string; ingestaConfigurada: boolean }> {
  const ingestaConfigurada = !!process.env.GPS_INGEST_SECRET
  if (!(await esAdmin())) return { vehiculos: [], pendientes: 0, error: MSG_ADMIN, ingestaConfigurada }
  const sb = createAdminClient()
  if (!sb) return { vehiculos: [], pendientes: 0, error: "Supabase no configurado", ingestaConfigurada }
  const { error: e0 } = await sb.from("vehiculos").select("id").limit(1)
  if (e0) return { vehiculos: [], pendientes: 0, error: "Falta ejecutar el script 68-flota-gps.sql en Supabase.", ingestaConfigurada }

  // Los agentes se evalúan también al consultar el mapa (limitados a 1 vez cada ~40 s)
  await evaluarFlota().catch(() => null)

  const vehs = await cargarVehiculos(sb, true)
  const cfg = await cargarConfig(sb)
  const sinSenal = Number(cfg.sin_senal_min) || 20
  const [{ data: ult }, { data: al }] = await Promise.all([
    vehs.length ? sb.from("gps_ultima").select("*").in("vehiculo_id", vehs.map((v) => v.id)) : Promise.resolve({ data: [] as any[] }),
    sb.from("gps_alertas").select("vehiculo_id").eq("atendida", false),
  ])
  const um = new Map<string, any>(((ult as any[]) || []).map((u) => [u.vehiculo_id, u]))
  const am = new Map<string, number>()
  for (const a of (al as any[]) || []) if (a.vehiculo_id) am.set(a.vehiculo_id, (am.get(a.vehiculo_id) || 0) + 1)
  const sv = await serviciosSeguimiento(sb, [...new Set(vehs.map((v) => v.conductor_id).filter(Boolean) as string[])], hoyMadrid())

  const res: VehiculoEnVivo[] = vehs.map((v) => {
    const u = um.get(v.id)
    const edad = u ? (Date.now() - new Date(u.ts).getTime()) / 60000 : null
    const estado: VehiculoEnVivo["estado"] = !u ? "sin_datos" : edad! > sinSenal ? "sin_senal" : (u.velocidad_kmh ?? 0) > 3 ? "moviendo" : "parado"
    return {
      ...v,
      pos: u ? { ts: u.ts, lat: u.lat, lng: u.lng, velocidad_kmh: u.velocidad_kmh, rumbo: u.rumbo, encendido: u.encendido, bateria: u.bateria } : null,
      estado,
      edad_min: edad !== null ? Math.round(edad) : null,
      alertas: am.get(v.id) || 0,
      servicios: v.conductor_id ? sv.get(v.conductor_id) || [] : [],
    }
  })
  return { vehiculos: res, pendientes: (al as any[])?.length || 0, ingestaConfigurada }
}

export interface Historial {
  puntos: { ts: string; lat: number; lng: number; v: number | null }[]
  resumen: { km: number; minMovimiento: number; minParado: number; velMax: number; paradas: ParadaGps[] }
  total: number
}

export async function getHistorial(vehiculoId: string, dia: string): Promise<Historial & { error?: string }> {
  await exigirAdmin()
  const vacio = { puntos: [], resumen: { km: 0, minMovimiento: 0, minParado: 0, velMax: 0, paradas: [] }, total: 0 }
  const sb = createAdminClient()
  if (!sb || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return { ...vacio, error: "Datos no válidos" }
  const desde = new Date(`${dia}T00:00:00+01:00`)
  const hasta = new Date(desde.getTime() + 24 * 3600000 + 3600000)
  const { data, error } = await sb.from("gps_posiciones").select("ts, lat, lng, velocidad_kmh").eq("vehiculo_id", vehiculoId).gte("ts", desde.toISOString()).lt("ts", hasta.toISOString()).order("ts", { ascending: true }).limit(20000)
  if (error) return { ...vacio, error: "No se pudo cargar el histórico" }
  const pts = ((data as any[]) || []) as PuntoGps[]
  const resumen = resumirRuta(pts)
  const paso = Math.max(1, Math.ceil(pts.length / 2000))
  const puntos = pts.filter((_, i) => i % paso === 0 || i === pts.length - 1).map((p) => ({ ts: p.ts, lat: p.lat, lng: p.lng, v: p.velocidad_kmh }))
  return { puntos, resumen, total: pts.length }
}

export async function getResumenSemana(): Promise<{ dia: string; vehiculo: string; km: number; min_movimiento: number; min_parado: number; vel_max_kmh: number; paradas: number }[]> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return []
  const desde = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10)
  const { data } = await sb.from("gps_resumen_diario").select("*").gte("dia", desde).order("dia", { ascending: false })
  const vehs = await cargarVehiculos(sb)
  const nm = new Map(vehs.map((v) => [v.id, v.alias || v.matricula]))
  return ((data as any[]) || []).map((r) => ({ dia: r.dia, vehiculo: nm.get(r.vehiculo_id) || "—", km: r.km || 0, min_movimiento: r.min_movimiento || 0, min_parado: r.min_parado || 0, vel_max_kmh: r.vel_max_kmh || 0, paradas: r.paradas || 0 }))
}

export async function getAlertas(soloPendientes = true): Promise<Alerta[]> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return []
  let q = sb.from("gps_alertas").select("*").order("creado_en", { ascending: false }).limit(200)
  if (soloPendientes) q = q.eq("atendida", false)
  const { data } = await q
  const vehs = await cargarVehiculos(sb)
  const nm = new Map(vehs.map((v) => [v.id, v.alias || v.matricula]))
  return ((data as any[]) || []).map((a) => ({ id: a.id, creado_en: a.creado_en, vehiculo_id: a.vehiculo_id, vehiculo: nm.get(a.vehiculo_id) || "—", albaran_id: a.albaran_id, tipo: a.tipo, severidad: a.severidad, mensaje: a.mensaje, atendida: a.atendida }))
}

export async function marcarAlertas(ids: string[] | "todas"): Promise<{ success: boolean }> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { success: false }
  const upd = { atendida: true, atendida_en: new Date().toISOString() }
  const { error } = ids === "todas" ? await sb.from("gps_alertas").update(upd).eq("atendida", false) : await sb.from("gps_alertas").update(upd).in("id", ids)
  return { success: !error }
}

export async function getConfigFlota(): Promise<Record<string, string>> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { ...CONFIG_DEFECTO }
  const c = await cargarConfig(sb)
  delete c.ultima_evaluacion
  return c
}

export async function guardarConfigFlota(valores: Record<string, string>): Promise<{ success: boolean; error?: string }> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { success: false, error: "Supabase no configurado" }
  const filas = Object.keys(CONFIG_DEFECTO).filter((k) => k in valores).map((k) => ({ clave: k, valor: String(valores[k] ?? "").trim() }))
  const { error } = await sb.from("gps_config").upsert(filas, { onConflict: "clave" })
  return error ? { success: false, error: "No se pudo guardar" } : { success: true }
}

export async function evaluarAhora(): Promise<{ success: boolean; mensaje: string }> {
  await exigirAdmin()
  const r = await evaluarFlota(true)
  if (!r) return { success: false, mensaje: "No se pudo evaluar la flota" }
  return { success: true, mensaje: `Evaluados ${r.vehiculos} vehículos · ${r.alertas} alertas nuevas · ${r.etas} ETA recalculadas · ${r.llegadas} llegadas` }
}

export interface InformeIA {
  resumen: string
  prioridades: { titulo: string; detalle: string; severidad: "alta" | "media" | "baja" }[]
  recomendaciones: string[]
}

/** Agente de IA "Supervisor de flota": analiza el estado actual y recomienda acciones. */
export async function ejecutarSupervisorIA(): Promise<{ success: boolean; informe?: InformeIA; error?: string }> {
  await exigirAdmin()
  if (!iaConfigurada()) return { success: false, error: "Falta configurar GEMINI_API_KEY para usar el agente de IA." }
  const estado = await getFlotaEstado()
  if (estado.error) return { success: false, error: estado.error }
  const alertas = await getAlertas(true)
  const semana = await getResumenSemana()
  const datos = {
    ahora: new Date().toLocaleString("es-ES", { timeZone: "Europe/Madrid" }),
    vehiculos: estado.vehiculos.map((v) => ({
      vehiculo: v.alias || v.matricula,
      conductor: v.conductor || "sin asignar",
      estado: v.estado,
      velocidad_kmh: v.pos?.velocidad_kmh ?? null,
      minutos_desde_ultima_posicion: v.edad_min,
      bateria_baliza: v.pos?.bateria ?? null,
      servicios_hoy: v.servicios.map((s) => ({ albaran: s.numero, cliente: s.cliente, horario_cliente: s.horario, estado_gps: s.estado_gps, eta: s.eta ? new Date(s.eta).toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }) : null, firmado: s.firmado })),
    })),
    alertas_pendientes: alertas.slice(0, 40).map((a) => ({ tipo: a.tipo, vehiculo: a.vehiculo, mensaje: a.mensaje, hace_min: Math.round((Date.now() - new Date(a.creado_en).getTime()) / 60000) })),
    ultimos_dias: semana.slice(0, 30),
  }
  try {
    const informe = await generarJSON<InformeIA>({
      system:
        "Eres el supervisor de flota de una empresa española de alquiler de material para eventos. Analiza el estado en tiempo real de los camiones y sus servicios. Responde SOLO en JSON con las claves: resumen (2-3 frases), prioridades (lista de {titulo, detalle, severidad: alta|media|baja}, máximo 6, ordenadas por urgencia), recomendaciones (lista de acciones concretas, máximo 6). Usa solo los datos facilitados, no inventes. Si todo va bien, dilo. Escribe en español claro.",
      prompt: JSON.stringify(datos),
      temperature: 0.2,
      timeoutMs: 45000,
    })
    return { success: true, informe }
  } catch {
    return { success: false, error: "El agente de IA no pudo responder ahora. Inténtalo de nuevo." }
  }
}

/** Genera el enlace público (24 h) para que el cliente siga su pedido. Devuelve la ruta relativa. */
export async function crearEnlaceSeguimiento(albaranId: string): Promise<{ success: boolean; ruta?: string; error?: string }> {
  await exigirAdmin()
  if (!/^[0-9a-f-]{36}$/i.test(albaranId)) return { success: false, error: "Albarán no válido" }
  const t = await tokenSeguimientoEnvio(albaranId)
  return { success: true, ruta: `/seguimiento-envio/${albaranId}?t=${encodeURIComponent(t)}` }
}

/** Posiciones ligeras para el mapa en tiempo real (se consulta cada pocos segundos). */
export async function getPosicionesVivo(): Promise<{ pos: Record<string, { ts: string; lat: number; lng: number; velocidad_kmh: number | null; rumbo: number | null; encendido: boolean | null; bateria: number | null }>; sinSenalMin: number; pendientes: number }> {
  await exigirAdmin()
  const sb = createAdminClient()
  if (!sb) return { pos: {}, sinSenalMin: 20, pendientes: 0 }
  const [{ data }, cfg, { count }] = await Promise.all([
    sb.from("gps_ultima").select("*"),
    cargarConfig(sb),
    sb.from("gps_alertas").select("id", { count: "exact", head: true }).eq("atendida", false),
  ])
  const pos: Record<string, any> = {}
  for (const u of (data as any[]) || []) pos[u.vehiculo_id] = { ts: u.ts, lat: u.lat, lng: u.lng, velocidad_kmh: u.velocidad_kmh, rumbo: u.rumbo, encendido: u.encendido, bateria: u.bateria }
  return { pos, sinSenalMin: Number(cfg.sin_senal_min) || 20, pendientes: count || 0 }
}

"use server"

import { exigirServicios, exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { generarJSON, iaConfigurada } from "@/lib/ai"
import { traficoAprendido } from "@/lib/trafico-flota"
import { geocodificar } from "@/lib/geocoding-server"
import { getServicios, asignarConductor, type Servicio } from "@/app/actions/servicios-actions"
import { hhmm, parseVentana, factorTrafico, type ParadaRuta } from "@/lib/ruta-optima"
import {
  construirFactor, diaSemana, mejorSalida, ordenarSubconjunto, repartir, simularOrden,
  type Entorno,
} from "@/lib/rutas-agente"

const SEDE = process.env.TRANIX_SEDE_DIRECCION || "Km 10, M-506, 28942 Fuenlabrada, Madrid, España"
const UA = "Tranix/1.0 (gestion de alquileres)"
const MAX_PARADAS_TOTAL = 40
const DESCARGA_DEFECTO = 60 // minutos de descarga/carga en cada parada
const MARGEN_DEFECTO = 20 // ± minutos sobre la hora de entrega indicada

type P = { lat: number; lon: number }

export interface ParadaAgente {
  orden: number
  servicioId: string
  tipo: "entrega" | "recogida"
  cliente: string
  telefono: string
  numeroPedido: string
  evento: string
  direccion: string
  ventana: string
  llegada: string
  esperaMin: number
  tardeMin: number
  tramoKm: number
  tramoMin: number
  lat: number
  lon: number
  conductorOriginal: string
  inicioDescarga: string
  finDescarga: string
  descargaMin: number
}

export interface RutaAgente {
  conductorId: string
  conductor: string
  paradas: ParadaAgente[]
  salida: string
  regreso: string
  kmTotal: number
  minutosTotal: number
  tardeTotal: number
  esperaTotal: number
  mapsUrl: string
  /** Minutos que se ahorran frente a hacerla por orden de horario saliendo a las 08:00 */
  ahorroMin: number
  salidaSugerida?: string
  riesgo: "bajo" | "medio" | "alto"
}

export interface CambioReparto {
  servicioId: string
  cliente: string
  de: string
  a: string
  aId: string
}

export interface PlanAgente {
  success: boolean
  error?: string
  fecha?: string
  fuenteTrafico?: "google" | "aprendido" | "estimado"
  muestrasTrafico?: number
  rutas?: RutaAgente[]
  sinConductor?: { servicioId: string; cliente: string; direccion: string; ventana: string; tipo: string }[]
  sinLocalizar?: { servicioId: string; cliente: string; direccion: string; motivo: string }[]
  cambios?: CambioReparto[]
  avisos?: string[]
  consejos?: string[]
  usaIA?: boolean
  descargaMin?: number
  margenMin?: number
  totales?: { servicios: number; km: number; minutos: number }
}

/* ---------------- Matriz por carretera (OSRM) y tráfico en vivo (opcional) ---------------- */
const kmRecta = (a: P, b: P) => {
  const rad = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

async function matrizOSRM(puntos: P[]): Promise<{ dur: number[][]; dist: number[][] }> {
  let dur = puntos.map((a) => puntos.map((b) => (kmRecta(a, b) * 1.3 * 60) / 40))
  let dist = puntos.map((a) => puntos.map((b) => kmRecta(a, b) * 1.3))
  try {
    const coords = puntos.map((p) => `${p.lon},${p.lat}`).join(";")
    const res = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) })
    const j: any = res.ok ? await res.json() : null
    if (j?.durations && j?.distances) {
      const d0 = dur, k0 = dist
      dur = j.durations.map((f: (number | null)[], a: number) => f.map((v, b) => (v == null ? d0[a][b] : v / 60)))
      dist = j.distances.map((f: (number | null)[], a: number) => f.map((v, b) => (v == null ? k0[a][b] : v / 1000)))
    }
  } catch {}
  return { dur, dist }
}

/** Tráfico en vivo/previsto de Google (solo si hay clave y la salida es futura): cuánto más lento que sin tráfico. */
async function factorGoogle(puntos: P[], duracionLibre: number[][], salidaISO: string): Promise<number | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY
  if (!key || puntos.length < 2 || puntos.length > 25) return null
  if (new Date(salidaISO).getTime() < Date.now() + 60000) return null
  try {
    const wp = puntos.map((p) => ({ waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lon } } } }))
    const res = await fetch("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "originIndex,destinationIndex,duration,condition" },
      body: JSON.stringify({ origins: wp, destinations: wp, travelMode: "DRIVE", routingPreference: "TRAFFIC_AWARE", departureTime: salidaISO }),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) return null
    const filas: any[] = await res.json()
    const ratios: number[] = []
    for (const f of filas) {
      if (f.originIndex === f.destinationIndex || f.condition !== "ROUTE_EXISTS") continue
      const seg = parseFloat(String(f.duration || "").replace("s", ""))
      const libre = duracionLibre[f.originIndex]?.[f.destinationIndex] * 60
      if (seg > 0 && libre > 60) ratios.push(seg / libre)
    }
    if (ratios.length < 3) return null
    ratios.sort((a, b) => a - b)
    return ratios[Math.floor(ratios.length / 2)]
  } catch {
    return null
  }
}

/* ---------------- Conductores ---------------- */
async function conductoresActivos(): Promise<{ id: string; nombre: string }[]> {
  const sb = createAdminClient()
  if (!sb) return []
  const { data } = await sb.from("usuarios_sistema").select("id, nombre, apellidos, username, activo, usuarios_sistema_roles!inner(roles!inner(nombre))").eq("usuarios_sistema_roles.roles.nombre", "conductor")
  return ((data as any[]) || [])
    .filter((u) => u.activo !== false)
    .map((u) => ({ id: String(u.id), nombre: `${u.nombre || ""} ${u.apellidos || ""}`.trim() || u.username || "Conductor" }))
}

export async function listarConductoresAgente(): Promise<{ id: string; nombre: string }[]> {
  const a = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!a.ok) return []
  return conductoresActivos()
}

/* ---------------- Vacaciones y ausencias ---------------- */
const MSG_TABLA_AUSENCIAS = "Falta crear la tabla de vacaciones: ejecuta scripts/70-ausencias-conductores.sql en Supabase."
const esFecha = (f: unknown) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f)

export interface Ausencia {
  id: string
  conductorId: string
  conductor: string
  desde: string
  hasta: string
  motivo: string
}

/** Conductores ausentes ese día (id → motivo). Si la tabla aún no existe, nadie está ausente. */
async function ausentesEn(fecha: string): Promise<Map<string, string>> {
  const m = new Map<string, string>()
  const sb = createAdminClient()
  if (!sb) return m
  const { data, error } = await sb.from("conductores_ausencias").select("conductor_id, motivo").lte("desde", fecha).gte("hasta", fecha)
  if (error) return m
  for (const a of (data as any[]) || []) m.set(String(a.conductor_id), String(a.motivo || "Ausente"))
  return m
}

/** Ausencias que terminan hoy o más adelante, para gestionarlas en pantalla. */
export async function listarAusenciasAgente(): Promise<{ success: boolean; error?: string; ausencias?: Ausencia[] }> {
  const a = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!a.ok) return { success: false, error: a.error }
  const sb = createAdminClient()
  if (!sb) return { success: false, error: "Supabase no configurado" }
  const hoy = new Date().toISOString().slice(0, 10)
  const { data, error } = await sb.from("conductores_ausencias").select("id, conductor_id, desde, hasta, motivo").gte("hasta", hoy).order("desde", { ascending: true }).limit(200)
  if (error) return { success: false, error: MSG_TABLA_AUSENCIAS }
  const todos = await conductoresActivos()
  return {
    success: true,
    ausencias: ((data as any[]) || []).map((x) => ({
      id: String(x.id), conductorId: String(x.conductor_id), conductor: todos.find((c) => c.id === String(x.conductor_id))?.nombre || "Conductor",
      desde: String(x.desde), hasta: String(x.hasta), motivo: String(x.motivo || "Vacaciones"),
    })),
  }
}

export async function guardarAusenciaAgente(d: { conductorId: string; desde: string; hasta: string; motivo?: string }): Promise<{ success: boolean; error?: string }> {
  const a = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!a.ok) return { success: false, error: a.error }
  if (!/^[0-9a-fA-F-]{36}$/.test(String(d?.conductorId || ""))) return { success: false, error: "Elige un conductor" }
  if (!esFecha(d.desde) || !esFecha(d.hasta)) return { success: false, error: "Indica las fechas" }
  if (d.hasta < d.desde) return { success: false, error: "La fecha final no puede ser anterior a la inicial" }
  const sb = createAdminClient()
  if (!sb) return { success: false, error: "Supabase no configurado" }
  const motivo = String(d.motivo || "Vacaciones").trim().slice(0, 80) || "Vacaciones"
  const { error } = await sb.from("conductores_ausencias").insert([{ conductor_id: d.conductorId, desde: d.desde, hasta: d.hasta, motivo }])
  if (error) return { success: false, error: MSG_TABLA_AUSENCIAS }
  return { success: true }
}

export async function eliminarAusenciaAgente(id: string): Promise<{ success: boolean; error?: string }> {
  const a = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!a.ok) return { success: false, error: a.error }
  if (!/^[0-9a-fA-F-]{36}$/.test(String(id || ""))) return { success: false, error: "Ausencia no válida" }
  const sb = createAdminClient()
  if (!sb) return { success: false, error: "Supabase no configurado" }
  const { error } = await sb.from("conductores_ausencias").delete().eq("id", id)
  if (error) return { success: false, error: "No se pudo eliminar" }
  return { success: true }
}

export interface ServicioDia {
  id: string
  tipo: string
  cliente: string
  direccion: string
  horario: string
  conductorId: string
  conductor: string
  sinDireccion: boolean
}

export interface ConductorDia {
  id: string
  nombre: string
  ausente: boolean
  motivo: string
  servicios: number
}

/** Servicios pendientes del día y estado de cada conductor (disponible o ausente) para elegir y repartir. */
export async function cargarDiaAgente(fecha: string): Promise<{ success: boolean; error?: string; servicios?: ServicioDia[]; conductores?: ConductorDia[] }> {
  const a = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!a.ok) return { success: false, error: a.error }
  if (!esFecha(fecha)) return { success: false, error: "Fecha no válida" }
  const sv = await getServicios(fecha, fecha)
  if (!sv.success) return { success: false, error: sv.error || "No se pudieron cargar los servicios" }
  const lista = sv.servicios.filter((s) => s.fecha === fecha && !s.sinFecha && s.categoria !== "realizado")
  const [todos, ausentes] = await Promise.all([conductoresActivos(), ausentesEn(fecha)])
  return {
    success: true,
    servicios: lista.map((s) => ({ id: s.id, tipo: s.tipo, cliente: s.cliente, direccion: s.direccion, horario: s.horario, conductorId: s.conductorId, conductor: s.conductor, sinDireccion: s.sinDireccion })),
    conductores: todos.map((c) => ({ id: c.id, nombre: c.nombre, ausente: ausentes.has(c.id), motivo: ausentes.get(c.id) || "", servicios: lista.filter((s) => s.conductorId === c.id).length })),
  }
}

/* ---------------- Plan del día ---------------- */
export async function planificarDiaAgente(opts: {
  fecha: string
  conductorId?: string // vacío = todos
  salida?: string // "auto" o HH:MM
  modo?: "optimizar" | "repartir"
  conductoresReparto?: string[]
  /** Solo en modo repartir: servicios sin conductor que se reparten (el resto de sin asignar no se toca) */
  soloServicios?: string[]
  respetarAsignados?: boolean
  descargaMin?: number // tiempo de descarga/carga por parada (por defecto 60)
  margenMin?: number // tolerancia sobre la hora de entrega (por defecto ±20)
}): Promise<PlanAgente> {
  const auth = await exigirServicios()
  if (!auth.ok) return { success: false, error: auth.error }
  const { fecha } = opts
  const descarga = Math.min(240, Math.max(5, Math.round(Number(opts.descargaMin ?? DESCARGA_DEFECTO)) || DESCARGA_DEFECTO))
  const margen = Math.min(120, Math.max(0, Math.round(Number(opts.margenMin ?? MARGEN_DEFECTO)) || 0))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { success: false, error: "Fecha no válida" }
  const u = auth.usuario
  const restringido = !u.roles?.includes("admin") && (u.roles?.includes("conductor") || false)
  let modo = opts.modo || "optimizar"
  if (restringido) modo = "optimizar"
  if (modo === "repartir") {
    const ed = await exigirModulo(["facturacion", "pedidos"], "editar")
    if (!ed.ok) return { success: false, error: "Repartir servicios requiere permiso de edición" }
  }

  const sv = await getServicios(fecha, fecha, restringido ? String(u.id) : opts.conductorId || undefined)
  if (!sv.success) return { success: false, error: sv.error || "No se pudieron cargar los servicios" }
  const elegidos = modo === "repartir" && opts.soloServicios?.length ? new Set(opts.soloServicios.map(String)) : null
  const servicios = sv.servicios
    .filter((s) => s.fecha === fecha && !s.sinFecha && s.categoria !== "realizado")
    // Con selección: solo los elegidos sin conductor; los ya asignados cuentan como carga fija del conductor
    .filter((s) => !elegidos || s.conductorId || elegidos.has(s.id))
    .slice(0, MAX_PARADAS_TOTAL)
  if (servicios.length === 0) return { success: true, fecha, rutas: [], sinConductor: [], sinLocalizar: [], avisos: [], consejos: ["No hay servicios pendientes ese día."], descargaMin: descarga, margenMin: margen, totales: { servicios: 0, km: 0, minutos: 0 } }

  // Localizar sede y direcciones
  const sede = await geocodificar(SEDE)
  if (!sede) return { success: false, error: "No se pudo localizar la sede (revisa TRANIX_SEDE_DIRECCION)" }
  const loc: { s: Servicio; p: P }[] = []
  const sinLocalizar: NonNullable<PlanAgente["sinLocalizar"]> = []
  for (const s of servicios) {
    const p = s.direccion ? (await geocodificar(s.direccion)) || (await geocodificar(s.direccion.match(/\b\d{5}\b.*$/)?.[0] || "")) : null
    if (p) loc.push({ s, p })
    else sinLocalizar.push({ servicioId: s.id, cliente: s.cliente, direccion: s.direccion, motivo: s.direccion ? "Dirección no localizada" : "Sin dirección" })
  }
  if (loc.length === 0) return { success: true, fecha, rutas: [], sinConductor: [], sinLocalizar, avisos: [], consejos: ["No se pudo localizar ninguna dirección."], totales: { servicios: 0, km: 0, minutos: 0 } }

  // Entorno de cálculo
  const puntos = [sede, ...loc.map((x) => x.p)]
  const { dur, dist } = await matrizOSRM(puntos)
  const dow = diaSemana(fecha)
  const paradas: ParadaRuta[] = loc.map(({ s }) => {
    // Hora de entrega del pedido: una sola hora = llegar dentro de ±margen; un rango se respeta tal cual
    const solo = String(s.horario || "").match(/^\s*(\d{1,2})\s*[:h.]\s*(\d{2})\s*$/)
    const v = solo ? { ini: Number(solo[1]) * 60 + Number(solo[2]) - margen, fin: Number(solo[1]) * 60 + Number(solo[2]) + margen } : parseVentana(s.horario)
    return { id: s.id, ventanaIni: v.ini, ventanaFin: v.fin, servicioMin: descarga }
  })
  const aprendido = await traficoAprendido()
  const salidaFija = opts.salida && /^\d{1,2}:\d{2}$/.test(opts.salida) ? Number(opts.salida.split(":")[0]) * 60 + Number(opts.salida.split(":")[1]) : null
  const salidaRef = salidaFija ?? 8 * 60
  const pesoFlota = aprendido.n >= 300
  let fuente: PlanAgente["fuenteTrafico"] = pesoFlota ? "aprendido" : "estimado"
  const fGoogle = await factorGoogle(puntos, dur, new Date(`${fecha}T${hhmm(salidaRef)}:00+01:00`).toISOString())
  let ancla: { minuto: number; factorReal: number } | undefined
  if (fGoogle) {
    ancla = { minuto: salidaRef, factorReal: fGoogle }
    fuente = "google"
  }
  const env: Entorno = { paradas, dur, dow, factor: construirFactor(aprendido.tabla, dow, ancla) }

  // Reparto de servicios a conductores
  const [todos, ausentes] = await Promise.all([conductoresActivos(), ausentesEn(fecha)])
  const disponibles = todos.filter((c) => !ausentes.has(c.id))
  const nombre = (id: string) => todos.find((c) => c.id === id)?.nombre || loc.find((x) => x.s.conductorId === id)?.s.conductor || "Conductor"
  const asignados = new Map<string, number[]>()
  const libres: number[] = []
  loc.forEach(({ s }, g) => {
    if (s.conductorId) asignados.set(s.conductorId, [...(asignados.get(s.conductorId) || []), g])
    else libres.push(g)
  })

  let cambios: CambioReparto[] = []
  const rutasIdx = new Map<string, number[]>()
  let sinConductor: NonNullable<PlanAgente["sinConductor"]> = []

  if (modo === "repartir") {
    const sel = (opts.conductoresReparto?.length ? opts.conductoresReparto : disponibles.map((c) => c.id)).filter((id) => disponibles.some((c) => c.id === id))
    if (sel.length === 0) return { success: false, error: todos.length > 0 ? "Todos los conductores están de vacaciones o ausentes ese día" : "No hay conductores activos para repartir" }
    const fijas = new Map<string, number[]>()
    const aRepartir = [...libres]
    for (const [cid, lista] of asignados) {
      if (opts.respetarAsignados !== false && sel.includes(cid)) fijas.set(cid, lista)
      else aRepartir.push(...lista)
    }
    const r = repartir(aRepartir, fijas, sel, env, salidaRef)
    for (const [cid, o] of r.rutas) if (o.length) rutasIdx.set(cid, o)
    // Servicios que no caben en ninguna ruta (límite por conductor): se avisa en lugar de perderlos
    const colocados = new Set([...r.rutas.values()].flat())
    sinConductor = aRepartir.filter((g) => !colocados.has(g)).map((g) => ({ servicioId: loc[g].s.id, cliente: loc[g].s.cliente, direccion: loc[g].s.direccion, ventana: loc[g].s.horario, tipo: loc[g].s.tipo }))
    for (const [cid, o] of rutasIdx) for (const g of o) {
      const s = loc[g].s
      if (s.conductorId !== cid) cambios.push({ servicioId: s.id, cliente: s.cliente, de: s.conductorId ? s.conductor : "Sin asignar", a: nombre(cid), aId: cid })
    }
  } else {
    for (const [cid, lista] of asignados) rutasIdx.set(cid, lista)
    sinConductor = libres.map((g) => ({ servicioId: loc[g].s.id, cliente: loc[g].s.cliente, direccion: loc[g].s.direccion, ventana: loc[g].s.horario, tipo: loc[g].s.tipo }))
  }

  // Optimizar cada ruta (orden y hora de salida)
  const rutas: RutaAgente[] = []
  for (const [cid, idxs] of rutasIdx) {
    let salida = salidaRef
    let orden: number[]
    let salidaSugerida: string | undefined
    if (salidaFija === null) {
      const m = mejorSalida(idxs, env, 6 * 60, 11 * 60)
      salida = m.salida
      orden = m.orden
    } else {
      orden = ordenarSubconjunto(idxs, env, salida)
      const m = mejorSalida(idxs, env, 6 * 60, 11 * 60)
      if (Math.abs(m.salida - salida) >= 20) {
        const actual = simularOrden(orden, env, salida)
        if (m.coste < actual.coste - 10) salidaSugerida = hhmm(m.salida)
      }
    }
    const sim = simularOrden(orden, env, salida)
    // Referencia: orden por horario, salida 08:00
    const porHorario = idxs.slice().sort((a, b) => (paradas[a].ventanaIni ?? 1e6) - (paradas[b].ventanaIni ?? 1e6))
    const base = simularOrden(porHorario, env, 8 * 60)
    let kmTotal = 0
    let pos = 0
    const pa: ParadaAgente[] = orden.map((g, k) => {
      const d = sim.detalle[k]
      const tramoKm = dist[pos][g + 1]
      kmTotal += tramoKm
      pos = g + 1
      const s = loc[g].s
      return {
        orden: k + 1, servicioId: s.id, tipo: s.tipo as "entrega" | "recogida", cliente: s.cliente, telefono: s.telefono, numeroPedido: s.numeroPedido, evento: s.evento,
        direccion: s.direccion, ventana: s.horario, llegada: hhmm(d.llegada), esperaMin: Math.round(d.esperaMin), tardeMin: Math.round(d.tardeMin),
        tramoKm: Math.round(tramoKm * 10) / 10, tramoMin: Math.round(d.viajeMin), lat: loc[g].p.lat, lon: loc[g].p.lon, conductorOriginal: s.conductor,
        inicioDescarga: hhmm(d.salida - descarga), finDescarga: hhmm(d.salida), descargaMin: descarga,
      }
    })
    kmTotal += dist[pos][0]
    const espera = pa.reduce((x, p) => x + p.esperaMin, 0)
    const tarde = Math.round(sim.tarde)
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(SEDE)}&destination=${encodeURIComponent(SEDE)}&waypoints=${pa.map((p) => encodeURIComponent(p.direccion)).join("%7C")}&travelmode=driving`
    const minutosTotal = Math.round(sim.fin - salida)
    rutas.push({
      conductorId: cid, conductor: cid ? nombre(cid) : "Sin conductor", paradas: pa, salida: hhmm(salida), regreso: hhmm(sim.fin),
      kmTotal: Math.round(kmTotal * 10) / 10, minutosTotal, tardeTotal: tarde, esperaTotal: espera, mapsUrl,
      ahorroMin: Math.max(0, Math.round(base.coste - sim.coste)), salidaSugerida,
      riesgo: tarde > 20 || minutosTotal > 600 ? "alto" : tarde > 0 || minutosTotal > 480 ? "medio" : "bajo",
    })
  }
  rutas.sort((a, b) => a.conductor.localeCompare(b.conductor))

  // Avisos propios + revisión de la IA (no cambia el orden: solo avisa y aconseja)
  const avisos: string[] = []
  for (const r of rutas) {
    const t = r.paradas.filter((p) => p.tardeMin > 0)
    if (t.length) avisos.push(`${r.conductor}: ${t.length} parada(s) llegarían tarde (${t.map((p) => p.cliente).join(", ")}).`)
    if (r.minutosTotal > 600) avisos.push(`${r.conductor}: jornada de ${Math.floor(r.minutosTotal / 60)} h ${r.minutosTotal % 60} min; conviene repartir.`)
  }
  const ausentesHoy = todos.filter((c) => ausentes.has(c.id))
  if (ausentesHoy.length) {
    const deAusentes = loc.filter(({ s }) => s.conductorId && ausentes.has(s.conductorId)).length
    avisos.push(`De vacaciones o ausentes ese día: ${ausentesHoy.map((c) => `${c.nombre} (${ausentes.get(c.id)})`).join(", ")}. No se les asigna trabajo${deAusentes ? `; ${deAusentes} servicio(s) que tenían asignados ${modo === "repartir" ? "se reparten entre el resto" : "necesitan nuevo conductor"}` : ""}.`)
  }
  if (sinConductor.length) avisos.push(modo === "repartir" ? `${sinConductor.length} servicio(s) no caben en las rutas (máximo ${12} paradas por conductor): asígnalos a mano o añade conductores.` : `${sinConductor.length} servicio(s) sin conductor: usa «Repartir entre conductores».`)
  if (sinLocalizar.length) avisos.push(`${sinLocalizar.length} servicio(s) con dirección no localizada: no están en ninguna ruta.`)
  let consejos: string[] = []
  const usaIA = iaConfigurada() && rutas.length > 0
  if (usaIA) {
    try {
      const ia: any = await generarJSON({
        system:
          "Eres el jefe de tráfico de una empresa de alquiler de material para eventos en la Comunidad de Madrid. Recibes las rutas ya optimizadas del día (orden, llegadas, tramos). Cada parada incluye un tiempo de descarga/carga y respeta la hora de entrega del pedido. " +
          "Con tu conocimiento de las carreteras de Madrid (M-30, M-40, M-45, M-50, A-42, A-5, A-3, A-1, A-6, M-506) y de los atascos por franja horaria, da hasta 4 consejos concretos y breves " +
          "(zonas conflictivas a esas horas, mejor momento para un tramo, riesgos de aparcamiento/acceso con camión, equilibrio de carga). No inventes datos que no estén en la entrada. " +
          'Responde SOLO JSON: {"consejos":["..."]}.',
        prompt: JSON.stringify({ fecha, dia_semana: dow, descarga_min_por_parada: descarga, margen_hora_entrega_min: margen, fuente_trafico: fuente, rutas: rutas.map((r) => ({ conductor: r.conductor, salida: r.salida, regreso: r.regreso, km: r.kmTotal, paradas: r.paradas.map((p) => ({ n: p.orden, tipo: p.tipo, direccion: p.direccion, ventana: p.ventana || "sin hora", llegada: p.llegada, tarde_min: p.tardeMin })) })) }),
        temperature: 0.2,
        timeoutMs: 20000,
      })
      if (Array.isArray(ia?.consejos)) consejos = ia.consejos.filter((x: unknown) => typeof x === "string").slice(0, 4)
    } catch {}
  }

  return {
    success: true, fecha, fuenteTrafico: fuente, muestrasTrafico: aprendido.n, rutas, sinConductor, sinLocalizar, cambios, avisos, consejos, usaIA,
    totales: { servicios: rutas.reduce((s, r) => s + r.paradas.length, 0), km: Math.round(rutas.reduce((s, r) => s + r.kmTotal, 0) * 10) / 10, minutos: rutas.reduce((s, r) => s + r.minutosTotal, 0) },
  }
}

/** Aplica el reparto propuesto: asigna cada servicio a su nuevo conductor. */
export async function aplicarRepartoAgente(cambios: { servicioId: string; aId: string }[]): Promise<{ success: boolean; error?: string; actualizados?: number }> {
  const ed = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!ed.ok) return { success: false, error: ed.error }
  const porConductor = new Map<string, string[]>()
  for (const c of (cambios || []).slice(0, 200)) {
    if (!c?.servicioId || !c?.aId) continue
    porConductor.set(c.aId, [...(porConductor.get(c.aId) || []), c.servicioId])
  }
  let total = 0
  for (const [cid, ids] of porConductor) {
    const r = await asignarConductor(ids, cid)
    if (!r.success) return { success: false, error: r.error || "No se pudo asignar", actualizados: total }
    total += r.actualizados || 0
  }
  return { success: true, actualizados: total }
}

/* ---------------- Vista de la semana ---------------- */
export interface DiaSemana {
  fecha: string
  total: number
  sinConductor: number
  porConductor: { id: string; nombre: string; n: number }[]
  carga: "vacio" | "baja" | "media" | "alta"
  trafico: "fluido" | "denso" | "muy denso"
}

export async function resumenSemanaAgente(desde: string): Promise<{ success: boolean; error?: string; dias?: DiaSemana[] }> {
  const auth = await exigirServicios()
  if (!auth.ok) return { success: false, error: auth.error }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) return { success: false, error: "Fecha no válida" }
  const fin = new Date(new Date(`${desde}T12:00:00Z`).getTime() + 6 * 86400000).toISOString().slice(0, 10)
  const restringido = !auth.usuario.roles?.includes("admin") && auth.usuario.roles?.includes("conductor")
  const sv = await getServicios(desde, fin, restringido ? String(auth.usuario.id) : undefined)
  if (!sv.success) return { success: false, error: sv.error }
  const dias: DiaSemana[] = []
  for (let i = 0; i < 7; i++) {
    const f = new Date(new Date(`${desde}T12:00:00Z`).getTime() + i * 86400000).toISOString().slice(0, 10)
    const lista = sv.servicios.filter((s) => s.fecha === f && !s.sinFecha && s.categoria !== "realizado")
    const m = new Map<string, { nombre: string; n: number }>()
    for (const s of lista) if (s.conductorId) m.set(s.conductorId, { nombre: s.conductor, n: (m.get(s.conductorId)?.n || 0) + 1 })
    const maxCond = Math.max(0, ...[...m.values()].map((x) => x.n))
    const sin = lista.filter((s) => !s.conductorId).length
    const dow = diaSemana(f)
    const picos = [8 * 60 + 30, 18 * 60 + 30].map((t) => factorTrafico(t, dow))
    const pico = Math.max(...picos)
    dias.push({
      fecha: f, total: lista.length, sinConductor: sin,
      porConductor: [...m].map(([id, v]) => ({ id, nombre: v.nombre, n: v.n })),
      carga: lista.length === 0 ? "vacio" : maxCond >= 10 || lista.length - sin >= 20 ? "alta" : maxCond >= 6 ? "media" : "baja",
      trafico: pico >= 1.6 ? "muy denso" : pico >= 1.2 ? "denso" : "fluido",
    })
  }
  return { success: true, dias }
}

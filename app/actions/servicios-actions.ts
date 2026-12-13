"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { generarJSON, iaConfigurada } from "@/lib/ai"
import { parseVentana, optimizar, simular, hhmm, type ParadaRuta } from "@/lib/ruta-optima"

const SEDE = process.env.TRANIX_SEDE_DIRECCION || "Km 10, M-506, 28942 Fuenlabrada, Madrid, España"
const UA = "Tranix/1.0 (gestion de alquileres)"
const MODULOS = ["facturacion", "pedidos", "informes"]
const HECHOS = ["entregado", "facturado", "completado", "recogido"]

export interface Servicio {
  id: string
  tipo: "entrega" | "recogida"
  estado: string
  categoria: "realizado" | "pendiente" | "futuro"
  fecha: string
  horario: string
  direccion: string
  cliente: string
  telefono: string
  pedidoId: string
  numeroPedido: string
  conductorId: string
  conductor: string
}

const dia = (v: unknown) => (v ? String(v).slice(0, 10) : "")
const hoyISO = () => new Date().toISOString().slice(0, 10)

/** ¿Debe ver solo sus servicios? Conductores y usuarios con "solo asignados". */
function esRestringido(u: any): boolean {
  if (u.roles?.includes("admin")) return false
  if (u.roles?.includes("conductor")) return true
  return MODULOS.some((m) => u.permisos?.[m]?.solo_asignados)
}

async function cargarServicios(opts: { desde: string; hasta: string; conductorId?: string; soloPendientes?: boolean }, usuario: any) {
  const supabase = createAdminClient()
  if (!supabase) return { error: "Supabase no configurado", servicios: [] as Servicio[], restringido: false }
  const restringido = esRestringido(usuario)
  const conductorId = restringido ? String(usuario.id) : opts.conductorId

  let q = supabase
    .from("albaranes")
    .select("*, pedido:pedidos(*)")
    .order("created_at", { ascending: false })
    .limit(3000)
  if (conductorId) q = q.eq("responsable_entrega", conductorId)
  const { data, error } = await q
  if (error) return { error: "No se pudieron cargar los servicios", servicios: [] as Servicio[], restringido }

  const albs = (data || []).filter((a: any) => a.es_subalbaran !== true && !["cancelado", "anulado"].includes(String(a.estado || "").toLowerCase()))

  const clienteIds = [...new Set(albs.map((a: any) => a.pedido?.cliente_id).filter(Boolean))]
  const condIds = [...new Set(albs.map((a: any) => a.responsable_entrega).filter(Boolean))]
  const [cl, co] = await Promise.all([
    clienteIds.length ? supabase.from("clientes").select("id, nombre, apellidos, empresa, telefono").in("id", clienteIds) : Promise.resolve({ data: [] as any[] }),
    condIds.length ? supabase.from("usuarios_sistema").select("id, nombre, apellidos, username").in("id", condIds) : Promise.resolve({ data: [] as any[] }),
  ])
  const clientes = new Map<string, any>(((cl as any).data || []).map((c: any) => [c.id, c]))
  const conductores = new Map<string, any>(((co as any).data || []).map((c: any) => [c.id, c]))
  const hoy = hoyISO()

  const servicios: Servicio[] = []
  for (const a of albs as any[]) {
    const p = a.pedido || {}
    const tipo: "entrega" | "recogida" = a.tipo === "recogida" ? "recogida" : "entrega"
    const fecha = dia(a.fecha_entrega) || dia(tipo === "recogida" ? p.fecha_fin : p.fecha_inicio) || dia(a.fecha_emision)
    if (!fecha || fecha < opts.desde || fecha > opts.hasta) continue
    const hecho = HECHOS.includes(String(a.estado || "").toLowerCase())
    if (opts.soloPendientes && hecho) continue
    const c = clientes.get(p.cliente_id)
    const cond = conductores.get(a.responsable_entrega)
    const horario = String((tipo === "recogida" ? p.horario_recogida : p.horario_entrega) || "").slice(0, 5)
    servicios.push({
      id: a.id,
      tipo,
      estado: a.estado || "pendiente",
      categoria: hecho ? "realizado" : fecha <= hoy ? "pendiente" : "futuro",
      fecha,
      horario,
      direccion: a.direccion_entrega || [p.calle, p.codigo_postal, p.ciudad].filter(Boolean).join(", "),
      cliente: p.cliente_nombre || (c ? `${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.empresa : "") || "Sin cliente",
      telefono: p.cliente_telefono || c?.telefono || "",
      pedidoId: a.pedido_id || p.id || "",
      numeroPedido: p.numero_pedido || "",
      conductorId: a.responsable_entrega || "",
      conductor: cond ? `${cond.nombre || ""} ${cond.apellidos || ""}`.trim() || cond.username : a.responsable_entrega ? "Conductor" : "Sin asignar",
    })
  }
  servicios.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horario.localeCompare(b.horario))
  return { servicios, restringido, error: undefined as string | undefined }
}

/** Servicios (entregas y recogidas) en un rango de fechas. Un conductor solo ve los suyos. */
export async function getServicios(desde: string, hasta: string, conductorId?: string) {
  const auth = await exigirModulo(MODULOS, "ver")
  if (!auth.ok) return { success: false as const, error: auth.error, servicios: [] as Servicio[], restringido: false }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return { success: false as const, error: "Fechas no válidas", servicios: [] as Servicio[], restringido: false }
  const r = await cargarServicios({ desde, hasta, conductorId }, auth.usuario)
  if (r.error) return { success: false as const, error: r.error, servicios: [] as Servicio[], restringido: r.restringido }
  return { success: true as const, servicios: r.servicios, restringido: r.restringido, error: undefined }
}

// ---------- Agente de ruta óptima ----------
type P = { lat: number; lon: number }
const cacheGeo = new Map<string, P | null>()
let sedeP: P | null = null
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function geo(q: string): Promise<P | null> {
  const k = q.toLowerCase().trim()
  if (!k) return null
  if (cacheGeo.has(k)) return cacheGeo.get(k)!
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(q)}`, {
      headers: { "User-Agent": UA, "Accept-Language": "es" },
      signal: AbortSignal.timeout(8000),
    })
    const j: any[] = r.ok ? await r.json() : []
    const p = j?.[0] ? { lat: Number(j[0].lat), lon: Number(j[0].lon) } : null
    cacheGeo.set(k, p)
    await pausa(1100)
    return p
  } catch {
    return null
  }
}

function kmRecta(a: P, b: P) {
  const R = 6371
  const rad = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export interface ParadaPlan {
  orden: number
  servicioId: string
  tipo: "entrega" | "recogida"
  cliente: string
  telefono: string
  numeroPedido: string
  direccion: string
  ventana: string
  llegada: string
  esperaMin: number
  tardeMin: number
  tramoKm: number
  tramoMin: number
  localizada: boolean
}

export interface PlanRuta {
  success: boolean
  error?: string
  paradas?: ParadaPlan[]
  sinLocalizar?: ParadaPlan[]
  salida?: string
  regreso?: string
  kmTotal?: number
  minutosTotal?: number
  tardeTotal?: number
  mapsUrl?: string
  consejos?: string[]
  avisos?: string[]
  ajustadoPorIA?: boolean
  usaIA?: boolean
}

/** Agente: ordena las entregas/recogidas pendientes de un conductor en un día según ventanas horarias, distancia por carretera y tráfico previsto. */
export async function planificarRuta(fecha: string, conductorId?: string, salidaHHMM = "08:00"): Promise<PlanRuta> {
  const auth = await exigirModulo(MODULOS, "ver")
  if (!auth.ok) return { success: false, error: auth.error }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { success: false, error: "Fecha no válida" }
  const ms = salidaHHMM.match(/^(\d{1,2}):(\d{2})$/)
  const salida = ms ? Number(ms[1]) * 60 + Number(ms[2]) : 480
  const dow = new Date(`${fecha}T12:00:00Z`).getUTCDay()

  const r = await cargarServicios({ desde: fecha, hasta: fecha, conductorId, soloPendientes: true }, auth.usuario)
  if (r.error) return { success: false, error: r.error }
  const servicios = r.servicios.slice(0, 12)
  if (servicios.length === 0) return { success: true, paradas: [], sinLocalizar: [], kmTotal: 0, minutosTotal: 0, consejos: ["No hay servicios pendientes ese día."] }

  if (!sedeP) sedeP = await geo(SEDE)
  if (!sedeP) return { success: false, error: "No se pudo localizar la sede" }

  const loc: { s: Servicio; p: P }[] = []
  const sin: Servicio[] = []
  for (const s of servicios) {
    const p = (await geo(s.direccion)) || (await geo(s.direccion.match(/\b\d{5}\b.*$/)?.[0] || ""))
    if (p) loc.push({ s, p })
    else sin.push(s)
  }
  const aPlan = (s: Servicio, i: number, extra?: Partial<ParadaPlan>): ParadaPlan => ({
    orden: i,
    servicioId: s.id,
    tipo: s.tipo,
    cliente: s.cliente,
    telefono: s.telefono,
    numeroPedido: s.numeroPedido,
    direccion: s.direccion,
    ventana: s.horario,
    llegada: "",
    esperaMin: 0,
    tardeMin: 0,
    tramoKm: 0,
    tramoMin: 0,
    localizada: false,
    ...extra,
  })
  const sinLocalizar = sin.map((s, i) => aPlan(s, i + 1))
  if (loc.length === 0) return { success: true, paradas: [], sinLocalizar, consejos: ["No se pudo localizar ninguna dirección. Revisa las direcciones de entrega."] }

  // Matriz de duración (min) y distancia (km) por carretera
  const puntos = [sedeP, ...loc.map((x) => x.p)]
  const N = puntos.length
  let dur: number[][] = puntos.map((a) => puntos.map((b) => (kmRecta(a, b) * 1.3 * 60) / 40))
  let dist: number[][] = puntos.map((a) => puntos.map((b) => kmRecta(a, b) * 1.3))
  try {
    const coords = puntos.map((p) => `${p.lon},${p.lat}`).join(";")
    const res = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12000) })
    const j: any = res.ok ? await res.json() : null
    if (j?.durations && j?.distances) {
      dur = j.durations.map((f: (number | null)[], a: number) => f.map((v, b) => (v == null ? dur[a][b] : v / 60)))
      dist = j.distances.map((f: (number | null)[], a: number) => f.map((v, b) => (v == null ? dist[a][b] : v / 1000)))
    }
  } catch {}

  const paradasR: ParadaRuta[] = loc.map(({ s }) => {
    const v = parseVentana(s.horario)
    return { id: s.id, ventanaIni: v.ini, ventanaFin: v.fin, servicioMin: 15 }
  })

  const ordenBase = optimizar(paradasR, dur, salida, dow)
  let orden = ordenBase
  let simBase = simular(ordenBase, paradasR, dur, salida, dow)
  let ajustadoPorIA = false
  let consejos: string[] = []
  let avisos: string[] = []
  const usaIA = iaConfigurada() && loc.length >= 2

  if (usaIA) {
    try {
      const resumen = ordenBase.map((i, k) => ({
        id: loc[i].s.id,
        tipo: loc[i].s.tipo,
        direccion: loc[i].s.direccion,
        ventana: loc[i].s.horario || "sin hora",
        llegada_prevista: hhmm(simBase.detalle[k].llegada),
      }))
      const ia: any = await generarJSON({
        system:
          "Eres el planificador de rutas de una empresa de alquiler de material para eventos en la Comunidad de Madrid. " +
          "Recibes un orden de paradas ya calculado (distancia por carretera y tráfico por franja horaria). " +
          "Tu trabajo: (1) revisar si, con tu conocimiento de las carreteras de Madrid (M-30, M-40, M-45, M-50, A-42, A-5, A-3, A-1, A-6, M-506...) y los atascos a esas horas, conviene cambiar el orden; " +
          "(2) dar avisos concretos (zonas conflictivas, riesgo de llegar tarde a una ventana, mejor hora de salida) y consejos breves. " +
          "Solo puedes reordenar usando EXACTAMENTE los mismos ids, sin añadir ni quitar. Si el orden ya es bueno, devuélvelo igual. " +
          'Responde SOLO JSON: {"orden":["id",...],"avisos":["..."],"consejos":["..."]}. Máximo 3 avisos y 3 consejos, frases cortas en español.',
        prompt: JSON.stringify({ fecha, dia_semana: dow, salida: hhmm(salida), sede: SEDE, paradas: resumen }),
        temperature: 0.2,
        timeoutMs: 20000,
      })
      if (Array.isArray(ia?.avisos)) avisos = ia.avisos.filter((x: any) => typeof x === "string").slice(0, 3)
      if (Array.isArray(ia?.consejos)) consejos = ia.consejos.filter((x: any) => typeof x === "string").slice(0, 3)
      const ids: string[] = Array.isArray(ia?.orden) ? ia.orden.map(String) : []
      const idxPorId = new Map(loc.map((x, i) => [x.s.id, i]))
      const propuesta = ids.map((id) => idxPorId.get(id))
      const valido = propuesta.length === loc.length && propuesta.every((x) => x !== undefined) && new Set(propuesta).size === loc.length
      if (valido) {
        const o = propuesta as number[]
        const s2 = simular(o, paradasR, dur, salida, dow)
        // Solo se acepta si mejora de verdad el cálculo (menos retraso o menos tiempo total)
        if (s2.coste < simBase.coste - 1) {
          orden = o
          simBase = s2
          ajustadoPorIA = true
        }
      }
    } catch {
      // Sin IA se mantiene el cálculo base
    }
  }

  const sim = simBase
  let kmTotal = 0
  let pos = 0
  const paradas: ParadaPlan[] = orden.map((i, k) => {
    const d = sim.detalle[k]
    const tramoKm = dist[pos][i + 1]
    kmTotal += tramoKm
    pos = i + 1
    return aPlan(loc[i].s, k + 1, {
      llegada: hhmm(d.llegada),
      esperaMin: Math.round(d.esperaMin),
      tardeMin: Math.round(d.tardeMin),
      tramoKm: Math.round(tramoKm * 10) / 10,
      tramoMin: Math.round(d.viajeMin),
      localizada: true,
    })
  })
  kmTotal += dist[pos][0]
  const tarde = paradas.filter((p) => p.tardeMin > 0)
  if (tarde.length) avisos.unshift(`${tarde.length} parada(s) llegarían tarde a su franja horaria: ${tarde.map((p) => p.cliente).join(", ")}. Valora salir antes.`)
  if (sinLocalizar.length) avisos.push(`${sinLocalizar.length} servicio(s) con dirección que no se pudo localizar: no están en la ruta.`)

  const dirs = paradas.map((p) => encodeURIComponent(p.direccion))
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(SEDE)}&destination=${encodeURIComponent(SEDE)}&waypoints=${dirs.join("%7C")}&travelmode=driving`

  return {
    success: true,
    paradas,
    sinLocalizar,
    salida: hhmm(salida),
    regreso: hhmm(sim.fin),
    kmTotal: Math.round(kmTotal * 10) / 10,
    minutosTotal: Math.round(sim.fin - salida),
    tardeTotal: Math.round(sim.tarde),
    mapsUrl,
    consejos,
    avisos,
    ajustadoPorIA,
    usaIA,
  }
}

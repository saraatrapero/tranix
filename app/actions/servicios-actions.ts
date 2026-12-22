"use server"

import { exigirServicios, exigirModulo, esSoloConductor } from "@/lib/auth-helpers"
import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/server"
import { generarJSON, iaConfigurada } from "@/lib/ai"
import { parseVentana, optimizar, simular, hhmm, type ParadaRuta } from "@/lib/ruta-optima"
import { construirFactor } from "@/lib/rutas-agente"
import { traficoAprendido } from "@/lib/trafico-flota"
import { geocodificar } from "@/lib/geocoding-server"
import { infoServicio } from "@/lib/servicio-albaran"

const SEDE = process.env.TRANIX_SEDE_DIRECCION || "Km 10, M-506, 28942 Fuenlabrada, Madrid, España"
const UA = "Tranix/1.0 (gestion de alquileres)"
const MODULOS = ["facturacion", "pedidos", "informes"]
const HECHOS = ["entregado", "facturado", "completado", "recogido"]

export type TipoServicio = "entrega" | "recogida" | "limpieza"

export interface Servicio {
  id: string
  tipo: TipoServicio
  estado: string
  categoria: "realizado" | "pendiente" | "futuro" | "sin_fecha"
  /** Vacía si el servicio está "sin definir" */
  fecha: string
  sinFecha: boolean
  horario: string
  direccion: string
  /** true si el albarán ni el pedido tienen una dirección de entrega utilizable */
  sinDireccion: boolean
  numeroAlbaran: string
  /** Servicio concreto: "Limpieza #2", "Montaje", "Transporte de ida"... */
  servicioDetalle: string
  servicioEmoji: string
  servicioClase: string
  esExtra: boolean
  evento: string
  cliente: string
  telefono: string
  pedidoId: string
  numeroPedido: string
  conductorId: string
  conductor: string
}

const DIRECCION_VACIA = /^(direcci[oó]n no especificada|sin direcci[oó]n|n\/d|null|undefined)?[\s,.\-–]*$/i

/** Dirección de entrega del servicio: la del albarán si es real; si no, la del pedido (calle, CP, ciudad). */
function direccionServicio(a: any, p: any): string {
  const propia = String(a.direccion_entrega || "").trim()
  if (propia && !DIRECCION_VACIA.test(propia)) return propia
  const delPedido = [p.calle, [p.codigo_postal, p.ciudad].filter(Boolean).join(" ")].map((x: unknown) => String(x || "").trim()).filter(Boolean).join(", ")
  if (delPedido && !DIRECCION_VACIA.test(delPedido)) return delPedido
  const ub = String(p.ubicacion || "").trim()
  return ub && !DIRECCION_VACIA.test(ub) ? ub : ""
}

const dia = (v: unknown) => (v ? String(v).slice(0, 10) : "")
/** Suma días a una fecha AAAA-MM-DD. */
const diaMas = (iso: string, n: number) => new Date(new Date(iso + "T12:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10)
const hoyISO = () => new Date().toISOString().slice(0, 10)

/** ¿Debe ver solo sus servicios? Conductores y usuarios con "solo asignados". */
function esRestringido(u: any): boolean {
  if (u.roles?.includes("admin")) return false
  if (esSoloConductor(u.roles) || u.roles?.includes("conductor")) return true
  return MODULOS.some((m) => u.permisos?.[m]?.solo_asignados)
}

async function cargarServicios(opts: { desde: string; hasta: string; conductorId?: string; soloPendientes?: boolean; incluirSinFecha?: boolean }, usuario: any) {
  const supabase = createAdminClient()
  if (!supabase) return { error: "Supabase no configurado", servicios: [] as Servicio[], restringido: false }
  const restringido = esRestringido(usuario)
  const sinAsignar = !restringido && opts.conductorId === "sin"
  const conductorId = restringido ? String(usuario.id) : sinAsignar ? undefined : opts.conductorId

  let q = supabase
    .from("albaranes")
    .select("*, pedido:pedidos(*)")
    .order("created_at", { ascending: false })
    .limit(3000)
  if (conductorId) q = q.eq("responsable_entrega", conductorId)
  // Filtrar en la base de datos (antes se traían los 3000 últimos y se filtraba aquí: los más antiguos se perdían en silencio).
  // (el rango se amplía ±1 día por si la columna lleva hora/zona horaria; el filtro exacto se aplica después)
  // Entran: los de fecha dentro del rango, los "sin fecha" y los que no tienen fecha propia (la toman del pedido).
  const orFecha = [`fecha_entrega.is.null`, `and(fecha_entrega.gte.${diaMas(opts.desde, -1)},fecha_entrega.lte.${diaMas(opts.hasta, 1)})`]
  if (opts.incluirSinFecha) orFecha.push(`fecha_pendiente.eq.true`)
  const qFiltrada = q.or(orFecha.join(","))
  let { data, error } = await qFiltrada
  if (error) {
    // Si falta alguna columna (p. ej. script 64 sin ejecutar), se vuelve a la carga sin filtrar por fecha
    ;({ data, error } = await q)
  }
  if (error) return { error: "No se pudieron cargar los servicios", servicios: [] as Servicio[], restringido }

  const albs = (data || []).filter((a: any) => (!sinAsignar || !a.responsable_entrega) && !["cancelado", "anulado"].includes(String(a.estado || "").toLowerCase()))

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
    const info = infoServicio(a)
    const t = String(a.tipo || "").toLowerCase()
    const tipo: TipoServicio = info.clave === "limpieza" ? "limpieza" : t === "recogida" || t === "retirada" || info.clave === "desmontaje" || info.clave === "transporte_vuelta" ? "recogida" : "entrega"
    const hecho = HECHOS.includes(String(a.estado || "").toLowerCase())
    const sinFecha = a.fecha_pendiente === true && !hecho
    if (sinFecha && !opts.incluirSinFecha) continue
    const fecha = sinFecha ? "" : dia(a.fecha_entrega) || dia(tipo === "recogida" ? p.fecha_fin : p.fecha_inicio) || dia(a.fecha_emision)
    if (!sinFecha && (!fecha || fecha < opts.desde || fecha > opts.hasta)) continue
    if (opts.soloPendientes && hecho) continue
    const c = clientes.get(p.cliente_id)
    const cond = conductores.get(a.responsable_entrega)
    const direccion = direccionServicio(a, p)
    const horario = String((tipo === "recogida" ? p.horario_recogida : p.horario_entrega) || "").slice(0, 5)
    servicios.push({
      id: a.id,
      tipo,
      estado: a.estado || "pendiente",
      categoria: hecho ? "realizado" : sinFecha ? "sin_fecha" : fecha <= hoy ? "pendiente" : "futuro",
      fecha,
      sinFecha,
      horario,
      direccion,
      sinDireccion: !direccion,
      numeroAlbaran: a.numero_albaran || "",
      servicioDetalle: info.detalle,
      servicioEmoji: info.emoji,
      servicioClase: info.className,
      esExtra: info.esExtra,
      evento: p.nombre_evento || "",
      cliente: p.cliente_nombre || (c ? `${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.empresa : "") || "Sin cliente",
      telefono: p.cliente_telefono || c?.telefono || "",
      pedidoId: a.pedido_id || p.id || "",
      numeroPedido: p.numero_pedido || "",
      conductorId: a.responsable_entrega || "",
      conductor: cond ? `${cond.nombre || ""} ${cond.apellidos || ""}`.trim() || cond.username : a.responsable_entrega ? "Conductor" : "Sin asignar",
    })
  }
  servicios.sort((a, b) => (a.sinFecha ? 1 : 0) - (b.sinFecha ? 1 : 0) || a.fecha.localeCompare(b.fecha) || a.horario.localeCompare(b.horario))
  return { servicios, restringido, error: undefined as string | undefined }
}

/** Servicios (entregas y recogidas) en un rango de fechas. Un conductor solo ve los suyos. */
export async function getServicios(desde: string, hasta: string, conductorId?: string) {
  const auth = await exigirServicios()
  if (!auth.ok) return { success: false as const, error: auth.error, servicios: [] as Servicio[], restringido: false }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return { success: false as const, error: "Fechas no válidas", servicios: [] as Servicio[], restringido: false }
  const r = await cargarServicios({ desde, hasta, conductorId, incluirSinFecha: true }, auth.usuario)
  if (r.error) return { success: false as const, error: r.error, servicios: [] as Servicio[], restringido: r.restringido }
  return { success: true as const, servicios: r.servicios, restringido: r.restringido, error: undefined }
}

// ---------- Agente de ruta óptima ----------
type P = { lat: number; lon: number }
let sedeP: P | null = null
const geo = (q: string): Promise<P | null> => geocodificar(q)

function kmRecta(a: P, b: P) {
  const R = 6371
  const rad = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export interface ParadaPlan {
  orden: number
  servicioId: string
  tipo: TipoServicio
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
  const auth = await exigirServicios()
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
    return { id: s.id, ventanaIni: v.ini, ventanaFin: v.fin, servicioMin: 60 }
  })

  // Tráfico: estimación por franja ajustada con lo aprendido de los camiones (GPS)
  const factor = construirFactor((await traficoAprendido()).tabla, dow)
  const ordenBase = optimizar(paradasR, dur, salida, dow, factor)
  let orden = ordenBase
  let simBase = simular(ordenBase, paradasR, dur, salida, dow, factor)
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
        const s2 = simular(o, paradasR, dur, salida, dow, factor)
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

// ---------- Cobros de mis clientes ----------
export interface CobroCliente {
  clienteId: string
  cliente: string
  telefono: string
  pendiente: number
  vencido: number
  facturas: { id: string; numero: string; vencimiento: string; total: number; estado: string; vencida: boolean }[]
}

/** Deuda pendiente y facturas cobradas recientemente de los clientes de MIS servicios (un conductor solo ve los suyos). */
export async function getCobrosConductor(conductorId?: string): Promise<{
  success: boolean
  error?: string
  clientes?: CobroCliente[]
  totalPendiente?: number
  totalVencido?: number
  cobradasRecientes?: { numero: string; cliente: string; total: number; fecha: string }[]
}> {
  const auth = await exigirServicios()
  if (!auth.ok) return { success: false, error: auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const restringido = esRestringido(auth.usuario)
  const cid = restringido ? String(auth.usuario.id) : conductorId

  let q = supabase.from("albaranes").select("pedido_id, pedido:pedidos(cliente_id)").limit(3000)
  if (cid) q = q.eq("responsable_entrega", cid)
  const { data: albs, error } = await q
  if (error) return { success: false, error: "No se pudieron cargar los cobros" }
  const clienteIds = [...new Set((albs || []).map((a: any) => a.pedido?.cliente_id).filter(Boolean))] as string[]
  if (clienteIds.length === 0) return { success: true, clientes: [], totalPendiente: 0, totalVencido: 0, cobradasRecientes: [] }

  const [fac, cli] = await Promise.all([
    supabase.from("facturas").select("id, numero_factura, cliente_id, fecha_emision, fecha_vencimiento, total, estado, updated_at").in("cliente_id", clienteIds),
    supabase.from("clientes").select("id, nombre, apellidos, empresa, telefono").in("id", clienteIds),
  ])
  const clientes = new Map<string, any>(((cli.data as any[]) || []).map((c) => [c.id, c]))
  const nombre = (id: string) => {
    const c = clientes.get(id)
    return c ? `${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.empresa || "Cliente" : "Cliente"
  }
  const hoy = hoyISO()
  const hace90 = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10)
  const mapa = new Map<string, CobroCliente>()
  const cobradas: { numero: string; cliente: string; total: number; fecha: string }[] = []
  for (const f of ((fac.data as any[]) || [])) {
    if (f.estado === "cancelada") continue
    if (f.estado === "pagada") {
      if (dia(f.updated_at || f.fecha_emision) >= hace90) cobradas.push({ numero: f.numero_factura, cliente: nombre(f.cliente_id), total: Number(f.total) || 0, fecha: dia(f.updated_at || f.fecha_emision) })
      continue
    }
    const total = Number(f.total) || 0
    const vencida = f.estado === "vencida" || (!!dia(f.fecha_vencimiento) && dia(f.fecha_vencimiento) < hoy)
    const g = mapa.get(f.cliente_id) ?? { clienteId: f.cliente_id, cliente: nombre(f.cliente_id), telefono: clientes.get(f.cliente_id)?.telefono || "", pendiente: 0, vencido: 0, facturas: [] as CobroCliente["facturas"] }
    g.pendiente += total
    if (vencida) g.vencido += total
    g.facturas.push({ id: f.id, numero: f.numero_factura, vencimiento: dia(f.fecha_vencimiento), total, estado: f.estado, vencida })
    mapa.set(f.cliente_id, g)
  }
  const lista = [...mapa.values()].sort((a, b) => b.vencido - a.vencido || b.pendiente - a.pendiente)
  return {
    success: true,
    clientes: lista,
    totalPendiente: lista.reduce((s, c) => s + c.pendiente, 0),
    totalVencido: lista.reduce((s, c) => s + c.vencido, 0),
    cobradasRecientes: cobradas.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 15),
  }
}

// ---------- Asignar conductor ----------
/**
 * Asigna (o quita, con cadena vacía) el conductor de uno o varios servicios (albaranes). Solo gestión: un conductor no puede.
 * - Los servicios ya entregados/facturados no se tocan (se cuentan como "omitidos").
 * - Los subalbaranes del albarán heredan el conductor, para que el conductor los vea al firmar.
 * - Con `incluirPedido` también se asigna la entrega/recogida del mismo pedido (mismo conductor ida y vuelta).
 */
export async function asignarConductor(
  albaranIds: string[],
  conductorId: string,
  opciones?: { incluirPedido?: boolean },
): Promise<{ success: boolean; error?: string; actualizados?: number; omitidos?: number; conductor?: string }> {
  const auth = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  let ids = [...new Set((albaranIds || []).map(String))].filter((x) => /^[0-9a-fA-F-]{36}$/.test(x)).slice(0, 200)
  if (ids.length === 0) return { success: false, error: "No hay servicios que asignar" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  let nombre = ""
  if (conductorId) {
    const { data } = await supabase.from("usuarios_sistema").select("id, nombre, apellidos, username, activo, usuarios_sistema_roles!inner(roles!inner(nombre))").eq("id", conductorId).eq("usuarios_sistema_roles.roles.nombre", "conductor").maybeSingle()
    if (!data) return { success: false, error: "Ese usuario no es un conductor" }
    if ((data as any).activo === false) return { success: false, error: "Ese conductor está desactivado" }
    nombre = `${(data as any).nombre || ""} ${(data as any).apellidos || ""}`.trim() || (data as any).username || ""
  }

  if (opciones?.incluirPedido) {
    const { data: base } = await supabase.from("albaranes").select("pedido_id").in("id", ids)
    const pedidos = [...new Set((base || []).map((a: any) => a.pedido_id).filter(Boolean))]
    if (pedidos.length) {
      const { data: hermanos } = await supabase.from("albaranes").select("id").in("pedido_id", pedidos).or("es_subalbaran.is.null,es_subalbaran.eq.false")
      ids = [...new Set([...ids, ...(hermanos || []).map((a: any) => String(a.id))])].slice(0, 400)
    }
  }

  const { error, count } = await supabase
    .from("albaranes")
    .update({ responsable_entrega: conductorId || null }, { count: "exact" })
    .in("id", ids)
    .not("estado", "in", "(entregado,facturado)")
  if (error) return { success: false, error: "No se pudo asignar el conductor" }

  // Los subalbaranes (limpiezas, extras) siguen al albarán padre
  await supabase
    .from("albaranes")
    .update({ responsable_entrega: conductorId || null })
    .in("albaran_padre_id", ids)
    .not("estado", "in", "(entregado,facturado)")

  revalidatePath("/servicios")
  revalidatePath("/facturacion")
  const actualizados = count ?? ids.length
  return { success: true, actualizados, omitidos: Math.max(ids.length - actualizados, 0), conductor: nombre }
}

// ---------- Fecha de los servicios ----------
/**
 * Pone fecha a uno o varios servicios, o los deja "sin definir" (fecha = null) para fijarla más adelante.
 * Los ya entregados/facturados no se tocan. Solo gestión.
 */
export async function asignarFechaServicio(albaranIds: string[], fecha: string | null): Promise<{ success: boolean; error?: string; actualizados?: number; omitidos?: number }> {
  const auth = await exigirModulo(["facturacion", "pedidos"], "editar")
  if (!auth.ok) return { success: false, error: auth.error }
  if (fecha !== null && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { success: false, error: "Fecha no válida" }
  const ids = [...new Set((albaranIds || []).map(String))].filter((x) => /^[0-9a-fA-F-]{36}$/.test(x)).slice(0, 200)
  if (ids.length === 0) return { success: false, error: "No hay servicios" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  const cambios = fecha === null ? { fecha_entrega: null, fecha_pendiente: true } : { fecha_entrega: fecha, fecha_pendiente: false }
  const { error, count } = await supabase.from("albaranes").update(cambios, { count: "exact" }).in("id", ids).not("estado", "in", "(entregado,facturado)")
  if (error) {
    const falta = /fecha_pendiente/i.test(error.message || "")
    return { success: false, error: falta ? "Falta ejecutar scripts/64-servicios-sin-fecha.sql en Supabase" : "No se pudo guardar la fecha" }
  }
  revalidatePath("/servicios")
  revalidatePath("/facturacion")
  const n = count ?? ids.length
  return { success: true, actualizados: n, omitidos: Math.max(ids.length - n, 0) }
}

// ---------- Avisos al conductor ----------
export interface AvisoConductor {
  id: string
  albaranId: string
  mensaje: string
  fecha: string
}

/** Avisos sin leer del conductor (la gestión ve todos). */
export async function getAvisosConductor(): Promise<{ success: boolean; avisos: AvisoConductor[] }> {
  const auth = await exigirServicios()
  if (!auth.ok) return { success: false, avisos: [] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, avisos: [] }
  let q = supabase.from("avisos_conductor").select("id, albaran_id, mensaje, created_at").eq("leido", false).order("created_at", { ascending: false }).limit(30)
  if (esRestringido(auth.usuario)) q = q.eq("conductor_id", String(auth.usuario.id))
  const { data, error } = await q
  if (error) return { success: false, avisos: [] }
  return { success: true, avisos: (data || []).map((a: any) => ({ id: a.id, albaranId: a.albaran_id || "", mensaje: a.mensaje, fecha: a.created_at })) }
}

export async function marcarAvisoLeido(id: string): Promise<{ success: boolean }> {
  const auth = await exigirServicios()
  if (!auth.ok || !/^[0-9a-fA-F-]{36}$/.test(id)) return { success: false }
  const supabase = createAdminClient()
  if (!supabase) return { success: false }
  let q = supabase.from("avisos_conductor").update({ leido: true }).eq("id", id)
  if (esRestringido(auth.usuario)) q = q.eq("conductor_id", String(auth.usuario.id))
  const { error } = await q
  return { success: !error }
}

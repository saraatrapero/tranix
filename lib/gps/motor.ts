/**
 * Motor de la flota GPS (solo servidor): ingesta de posiciones y agentes automáticos.
 * No es un fichero "use server": lo usan la API de ingesta, el cron y las server actions.
 */
import { createAdminClient } from "@/lib/supabase/server"
import { geocodificar } from "@/lib/geocoding-server"
import { distanciaM, hoyMadrid, minutosParado, resumirRuta, type PuntoGps } from "./geo"
import type { PosicionEntrante } from "./ingesta"

export const CONFIG_DEFECTO: Record<string, string> = {
  velocidad_max_kmh: "110",
  parada_larga_min: "30",
  sin_senal_min: "20",
  radio_llegada_m: "150",
  hora_limite_entrega: "20:00",
  base_lat: "",
  base_lng: "",
  base_radio_m: "300",
  retencion_dias: "90",
  avisos_email: "1",
}

type Sb = NonNullable<ReturnType<typeof createAdminClient>>

export async function cargarConfig(sb: Sb): Promise<Record<string, string>> {
  const { data } = await sb.from("gps_config").select("clave, valor")
  const cfg = { ...CONFIG_DEFECTO }
  for (const r of (data as any[]) || []) cfg[r.clave] = r.valor
  return cfg
}

const num = (v: string | undefined, def: number) => {
  const n = Number(v)
  return Number.isFinite(n) && v !== "" ? n : def
}

const TIPOS_EMAIL = ["retraso", "parada_larga", "sin_senal", "exceso_velocidad"]

/** Envía un aviso por email a los administradores (Resend). Nunca lanza error. */
async function avisarPorEmail(sb: Sb, tipo: string, mensaje: string) {
  try {
    const key = process.env.RESEND_API_KEY
    if (!key) return
    const cfg = await cargarConfig(sb)
    if (cfg.avisos_email === "0") return
    let destinos = (process.env.GPS_ALERT_EMAIL || "").split(",").map((x) => x.trim()).filter(Boolean)
    if (!destinos.length) {
      const { data } = await sb.from("usuarios_sistema").select("email, activo, usuarios_sistema_roles!inner(roles!inner(nombre))").eq("usuarios_sistema_roles.roles.nombre", "admin")
      destinos = ((data as any[]) || []).filter((u) => u.activo !== false && u.email).map((u) => u.email)
    }
    if (!destinos.length) return
    const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || "Tranix <onboarding@resend.dev>",
        to: destinos,
        subject: `Flota GPS: ${tipo.replace("_", " ")}`,
        html: `<div style="font-family:sans-serif"><p>${esc(mensaje)}</p><p style="color:#666;font-size:12px">Aviso automático de Flota GPS.</p></div>`,
      }),
      signal: AbortSignal.timeout(8000),
    })
  } catch {}
}

/** Crea una alerta salvo que ya haya una igual (mismo vehículo/tipo/albarán) reciente. */
async function alertar(
  sb: Sb,
  a: { vehiculo_id: string; albaran_id?: string | null; tipo: string; severidad?: string; mensaje: string; datos?: any },
  enfriamientoMin: number,
) {
  const desde = new Date(Date.now() - enfriamientoMin * 60000).toISOString()
  let q = sb.from("gps_alertas").select("id").eq("vehiculo_id", a.vehiculo_id).eq("tipo", a.tipo).gte("creado_en", desde).limit(1)
  q = a.albaran_id ? q.eq("albaran_id", a.albaran_id) : q
  const { data } = await q
  if (data && data.length) return false
  await sb.from("gps_alertas").insert({
    vehiculo_id: a.vehiculo_id,
    albaran_id: a.albaran_id || null,
    tipo: a.tipo,
    severidad: a.severidad || "aviso",
    mensaje: a.mensaje,
    datos: a.datos || null,
  })
  if (TIPOS_EMAIL.includes(a.tipo)) await avisarPorEmail(sb, a.tipo, a.mensaje)
  return true
}

export interface ResultadoIngesta {
  recibidas: number
  guardadas: number
  desconocidas: string[]
}

/** Guarda posiciones de las balizas y actualiza la última posición + alertas en tiempo real. */
export async function ingestarPosiciones(entrada: PosicionEntrante[]): Promise<ResultadoIngesta> {
  const sb = createAdminClient()
  if (!sb) throw new Error("Supabase no configurado")
  const res: ResultadoIngesta = { recibidas: entrada.length, guardadas: 0, desconocidas: [] }
  if (!entrada.length) return res

  const ahora = Date.now()
  const validas = entrada.filter((p) => p.ts.getTime() <= ahora + 5 * 60000 && p.ts.getTime() >= ahora - 7 * 86400000)
  const ids = [...new Set(validas.map((p) => p.dispositivo))]
  const { data: vehs } = await sb.from("vehiculos").select("id, matricula, alias, gps_dispositivo_id, activo").in("gps_dispositivo_id", ids)
  const porDisp = new Map<string, any>(((vehs as any[]) || []).map((v) => [v.gps_dispositivo_id, v]))
  for (const id of ids) if (!porDisp.has(id)) res.desconocidas.push(id)

  const cfg = await cargarConfig(sb)
  const velMax = num(cfg.velocidad_max_kmh, 110)

  const filas = validas
    .filter((p) => porDisp.get(p.dispositivo)?.activo !== false && porDisp.has(p.dispositivo))
    .map((p) => ({
      vehiculo_id: porDisp.get(p.dispositivo).id,
      ts: p.ts.toISOString(),
      lat: p.lat,
      lng: p.lng,
      velocidad_kmh: p.velocidad_kmh,
      rumbo: p.rumbo,
      altitud: p.altitud,
      precision_m: p.precision_m,
      bateria: p.bateria,
      encendido: p.encendido,
      odometro_m: p.odometro_m,
    }))
  if (!filas.length) return res

  const { error } = await sb.from("gps_posiciones").upsert(filas, { onConflict: "vehiculo_id,ts", ignoreDuplicates: true })
  if (error) throw new Error("No se pudieron guardar las posiciones: " + error.message)
  res.guardadas = filas.length

  // Última posición de cada vehículo (la más reciente del lote, sin pisar una más nueva)
  const ultima = new Map<string, (typeof filas)[number]>()
  for (const f of filas) {
    const u = ultima.get(f.vehiculo_id)
    if (!u || f.ts > u.ts) ultima.set(f.vehiculo_id, f)
  }
  const { data: previas } = await sb.from("gps_ultima").select("vehiculo_id, ts").in("vehiculo_id", [...ultima.keys()])
  const tsPrevio = new Map<string, string>(((previas as any[]) || []).map((r) => [r.vehiculo_id, r.ts]))
  for (const [vid, f] of ultima) {
    const prev = tsPrevio.get(vid)
    if (prev && new Date(prev).getTime() >= new Date(f.ts).getTime()) continue
    await sb.from("gps_ultima").upsert(
      {
        vehiculo_id: vid,
        ts: f.ts,
        lat: f.lat,
        lng: f.lng,
        velocidad_kmh: f.velocidad_kmh,
        rumbo: f.rumbo,
        encendido: f.encendido,
        bateria: f.bateria,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: "vehiculo_id" },
    )
    // Exceso de velocidad en tiempo real (mensaje con enfriamiento de 15 min)
    if (f.velocidad_kmh != null && f.velocidad_kmh > velMax) {
      const v = [...porDisp.values()].find((x) => x.id === vid)
      await alertar(
        sb,
        {
          vehiculo_id: vid,
          tipo: "exceso_velocidad",
          mensaje: `${v?.alias || v?.matricula || "Vehículo"} circula a ${Math.round(f.velocidad_kmh)} km/h (límite configurado ${velMax}).`,
          datos: { velocidad: f.velocidad_kmh, lat: f.lat, lng: f.lng },
        },
        15,
      )
    }
  }
  return res
}

/* ------------------------------------------------------------------ */
/* Agentes automáticos                                                  */
/* ------------------------------------------------------------------ */

const HECHOS = ["entregado", "facturado", "completado", "recogido", "cancelado", "anulado"]
const DIRECCION_VACIA = /^(direcci[oó]n no especificada|sin direcci[oó]n|n\/d|null|undefined)?[\s,.\-–]*$/i

export function direccionDeServicio(a: any, p: any): string {
  const propia = String(a.direccion_entrega || "").trim()
  if (propia && !DIRECCION_VACIA.test(propia)) return propia
  const delPedido = [p?.calle, [p?.codigo_postal, p?.ciudad].filter(Boolean).join(" ")].map((x: unknown) => String(x || "").trim()).filter(Boolean).join(", ")
  if (delPedido && !DIRECCION_VACIA.test(delPedido)) return delPedido
  const ub = String(p?.ubicacion || "").trim()
  return ub && !DIRECCION_VACIA.test(ub) ? ub : ""
}

/** Tiempo/distancia por carretera con OSRM; si falla, estimación en línea recta a 45 km/h. */
async function rutaOSRM(o: { lat: number; lng: number }, d: { lat: number; lng: number }): Promise<{ distancia_m: number; duracion_s: number; aprox: boolean }> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=false`
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Tranix/1.0 (gestion de alquileres)" } })
    if (r.ok) {
      const j: any = await r.json()
      const ruta = j?.routes?.[0]
      if (ruta) return { distancia_m: Math.round(ruta.distance), duracion_s: Math.round(ruta.duration), aprox: false }
    }
  } catch {}
  const m = distanciaM(o, d) * 1.3
  return { distancia_m: Math.round(m), duracion_s: Math.round(m / (45 / 3.6)), aprox: true }
}

export interface ResumenEvaluacion {
  vehiculos: number
  alertas: number
  etas: number
  llegadas: number
}

const MIN_ENTRE_EVALUACIONES_S = 40

/** Ejecuta todos los agentes automáticos. Se limita a una vez cada ~40 s salvo `forzar`. */
export async function evaluarFlota(forzar = false): Promise<ResumenEvaluacion | null> {
  const sb = createAdminClient()
  if (!sb) return null
  const cfg = await cargarConfig(sb)
  const ultimaEval = Number(cfg.ultima_evaluacion || 0)
  if (!forzar && Date.now() - ultimaEval < MIN_ENTRE_EVALUACIONES_S * 1000) return null
  await sb.from("gps_config").upsert({ clave: "ultima_evaluacion", valor: String(Date.now()) }, { onConflict: "clave" })

  const out: ResumenEvaluacion = { vehiculos: 0, alertas: 0, etas: 0, llegadas: 0 }
  const sinSenalMin = num(cfg.sin_senal_min, 20)
  const paradaMin = num(cfg.parada_larga_min, 30)
  const radio = num(cfg.radio_llegada_m, 150)
  const base = cfg.base_lat && cfg.base_lng ? { lat: Number(cfg.base_lat), lng: Number(cfg.base_lng) } : null
  const baseRadio = num(cfg.base_radio_m, 300)
  const [hl, ml] = (cfg.hora_limite_entrega || "20:00").split(":").map(Number)

  const { data: vehs } = await sb.from("vehiculos").select("*").eq("activo", true)
  const lista = (vehs as any[]) || []
  if (!lista.length) return out
  const { data: ult } = await sb.from("gps_ultima").select("*").in("vehiculo_id", lista.map((v) => v.id))
  const ultimas = new Map<string, any>(((ult as any[]) || []).map((u) => [u.vehiculo_id, u]))
  const hoy = hoyMadrid()
  const nombre = (v: any) => v.alias || v.matricula
  const alertaN = async (...a: Parameters<typeof alertar>) => {
    if (await alertar(...a)) out.alertas++
  }

  for (const v of lista) {
    out.vehiculos++
    const u = ultimas.get(v.id)
    if (!u) continue
    const edadMin = (Date.now() - new Date(u.ts).getTime()) / 60000
    const enBase = base ? distanciaM(base, u) <= baseRadio : false

    // Servicios de hoy pendientes del conductor del vehículo
    let servicios: any[] = []
    if (v.conductor_id) {
      const { data } = await sb.from("albaranes").select("*, pedido:pedidos(*)").eq("responsable_entrega", v.conductor_id).eq("fecha_entrega", hoy)
      servicios = ((data as any[]) || []).filter((a) => !HECHOS.includes(String(a.estado || "").toLowerCase()) && !a.firma_cliente)
    }

    // 1) Sin señal
    if (edadMin > sinSenalMin && u.encendido !== false && (servicios.length > 0 || !enBase)) {
      await alertaN(sb, { vehiculo_id: v.id, tipo: "sin_senal", severidad: servicios.length ? "critica" : "aviso", mensaje: `${nombre(v)} lleva ${Math.round(edadMin)} min sin enviar posición.` }, 120)
    }

    // 2) Parada larga fuera de base/destino
    if (edadMin <= sinSenalMin) {
      const { data: rec } = await sb
        .from("gps_posiciones")
        .select("ts, lat, lng, velocidad_kmh")
        .eq("vehiculo_id", v.id)
        .gte("ts", new Date(Date.now() - 3 * 3600000).toISOString())
        .order("ts", { ascending: true })
        .limit(1500)
      const pts = ((rec as any[]) || []) as PuntoGps[]
      const parado = minutosParado(pts)
      if (parado >= paradaMin && !enBase) {
        const { data: etas } = await sb.from("gps_eta").select("dest_lat, dest_lng").in("albaran_id", servicios.map((s) => s.id).concat(["00000000-0000-0000-0000-000000000000"]))
        const cerca = ((etas as any[]) || []).some((e) => e.dest_lat != null && distanciaM(u, { lat: e.dest_lat, lng: e.dest_lng }) <= radio * 2)
        if (!cerca) {
          await alertaN(sb, { vehiculo_id: v.id, tipo: "parada_larga", mensaje: `${nombre(v)} lleva ${Math.round(parado)} min parado fuera de base y de destino.`, datos: { lat: u.lat, lng: u.lng, minutos: Math.round(parado) } }, 90)
        }
      }
    }

    // 3) ETA / llegadas por servicio (máx. 4 por vehículo para no saturar OSRM)
    servicios.sort((a, b) => String(a.pedido?.horario_entrega || "").localeCompare(String(b.pedido?.horario_entrega || "")))
    for (const s of servicios.slice(0, 4)) {
      const { data: prev } = await sb.from("gps_eta").select("*").eq("albaran_id", s.id).maybeSingle()
      let dest = prev && prev.dest_lat != null ? { lat: prev.dest_lat as number, lng: prev.dest_lng as number } : null
      if (!dest && !prev) {
        const dir = direccionDeServicio(s, s.pedido || {})
        if (dir) {
          const g = (await geocodificar(dir)) || (await geocodificar(dir.match(/\b\d{5}\b.*$/)?.[0] || ""))
          if (g) dest = { lat: g.lat, lng: g.lon }
        }
        if (!dest) {
          await sb.from("gps_eta").upsert({ albaran_id: s.id, vehiculo_id: v.id, estado: "sin_destino", calculado_en: new Date().toISOString() }, { onConflict: "albaran_id" })
          await alertaN(sb, { vehiculo_id: v.id, albaran_id: s.id, tipo: "sin_destino", severidad: "info", mensaje: `Servicio ${s.numero_albaran || ""} sin dirección localizable: no se puede calcular la llegada.` }, 600)
          continue
        }
      }
      if (!dest) continue
      const dist = distanciaM(u, dest)
      const yaLlego = prev?.estado === "llegado"
      if (dist <= radio && !yaLlego) {
        await sb.from("gps_eta").upsert({ albaran_id: s.id, vehiculo_id: v.id, dest_lat: dest.lat, dest_lng: dest.lng, estado: "llegado", llegada_real: new Date(u.ts).toISOString(), eta: new Date(u.ts).toISOString(), distancia_m: Math.round(dist), duracion_s: 0, calculado_en: new Date().toISOString() }, { onConflict: "albaran_id" })
        out.llegadas++
        await alertaN(sb, { vehiculo_id: v.id, albaran_id: s.id, tipo: "llegada", severidad: "info", mensaje: `${nombre(v)} ha llegado al servicio ${s.numero_albaran || ""} (${s.pedido?.nombre_evento || s.pedido?.cliente_nombre || "cliente"}).` }, 600)
        continue
      }
      if (yaLlego) continue
      // Recalcular solo si se ha movido >300 m o han pasado >3 min
      const mov = prev?.calc_lat != null ? distanciaM({ lat: prev.calc_lat, lng: prev.calc_lng }, u) : Infinity
      const edadCalc = prev?.calculado_en ? (Date.now() - new Date(prev.calculado_en).getTime()) / 60000 : Infinity
      let eta = prev?.eta ? new Date(prev.eta) : null
      if (mov > 300 || edadCalc > 3 || !eta) {
        const r = await rutaOSRM(u, dest)
        eta = new Date(Date.now() + r.duracion_s * 1000)
        await sb.from("gps_eta").upsert({ albaran_id: s.id, vehiculo_id: v.id, dest_lat: dest.lat, dest_lng: dest.lng, estado: "en_ruta", eta: eta.toISOString(), distancia_m: r.distancia_m, duracion_s: r.duracion_s, calculado_en: new Date().toISOString(), calc_lat: u.lat, calc_lng: u.lng }, { onConflict: "albaran_id" })
        out.etas++
      }
      // 4) Retraso: ETA posterior a la hora límite, o posterior al horario del cliente + 30 min
      const horario = String(s.pedido?.horario_entrega || "").slice(0, 5)
      const horaLocal = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(eta!)) * 60 + Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", minute: "2-digit" }).format(eta!))
      const limMin = (hl || 20) * 60 + (ml || 0)
      let motivo = ""
      if (horaLocal > limMin) motivo = `llegaría a las ${String(Math.floor(horaLocal / 60)).padStart(2, "0")}:${String(horaLocal % 60).padStart(2, "0")}, pasada la hora límite`
      else if (/^\d{2}:\d{2}$/.test(horario)) {
        const hm = Number(horario.slice(0, 2)) * 60 + Number(horario.slice(3))
        if (horaLocal > hm + 30) motivo = `llegaría a las ${String(Math.floor(horaLocal / 60)).padStart(2, "0")}:${String(horaLocal % 60).padStart(2, "0")} y el cliente espera sobre las ${horario}`
      }
      if (motivo) await alertaN(sb, { vehiculo_id: v.id, albaran_id: s.id, tipo: "retraso", mensaje: `Retraso previsto en ${s.numero_albaran || "servicio"}: ${nombre(v)} ${motivo}.` }, 120)
    }
  }

  await resumenDiario(sb, lista, hoy)
  return out
}

/** Resumen de km/tiempos del día por vehículo (se recalcula en cada evaluación; es barato). */
async function resumenDiario(sb: Sb, vehs: any[], dia: string) {
  const desde = new Date(`${dia}T00:00:00+01:00`).toISOString()
  for (const v of vehs) {
    const { data } = await sb.from("gps_posiciones").select("ts, lat, lng, velocidad_kmh").eq("vehiculo_id", v.id).gte("ts", desde).order("ts", { ascending: true }).limit(5000)
    const pts = ((data as any[]) || []) as PuntoGps[]
    if (pts.length < 2) continue
    const r = resumirRuta(pts)
    await sb.from("gps_resumen_diario").upsert(
      { vehiculo_id: v.id, dia, km: r.km, min_movimiento: r.minMovimiento, min_parado: r.minParado, vel_max_kmh: r.velMax, paradas: r.paradas.length, primera_posicion: pts[0].ts, ultima_posicion: pts[pts.length - 1].ts },
      { onConflict: "vehiculo_id,dia" },
    )
  }
}

/** Borra posiciones antiguas según la retención configurada. */
export async function purgarPosiciones(): Promise<number> {
  const sb = createAdminClient()
  if (!sb) return 0
  const cfg = await cargarConfig(sb)
  const dias = Math.max(7, num(cfg.retencion_dias, 90))
  const { count } = await sb.from("gps_posiciones").delete({ count: "exact" }).lt("ts", new Date(Date.now() - dias * 86400000).toISOString())
  return count || 0
}

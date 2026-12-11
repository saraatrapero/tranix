"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"

const SEDE = process.env.TRANIX_SEDE_DIRECCION || "Km 10, M-506, 28942 Fuenlabrada, Madrid, España"
const UA = "Tranix/1.0 (gestion de alquileres)"
type P = { lat: number; lon: number }
const cache = new Map<string, P | null>()
let sedeP: P | null = null

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function geo(q: string): Promise<P | null> {
  const k = q.toLowerCase()
  if (cache.has(k)) return cache.get(k)!
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(q)}`, {
      headers: { "User-Agent": UA, "Accept-Language": "es" },
      signal: AbortSignal.timeout(8000),
    })
    const j: any[] = r.ok ? await r.json() : []
    const p = j?.[0] ? { lat: Number(j[0].lat), lon: Number(j[0].lon) } : null
    cache.set(k, p)
    await pausa(1100) // Nominatim: máximo 1 petición por segundo
    return p
  } catch {
    return null
  }
}

function km(a: P, b: P) {
  const R = 6371
  const rad = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export interface Parada {
  tipo: "entrega" | "recogida"
  orden: number
  pedidoId: string
  numero: string
  cliente: string
  telefono: string
  evento: string
  direccion: string
  localizada: boolean
  kmDesdeAnterior?: number
}

/** Plan de un día: entregas (inicio del pedido) y recogidas (fin), ordenadas por proximidad desde la sede. */
export async function getRutaDia(fecha: string): Promise<{
  success: boolean
  error?: string
  paradas?: Parada[]
  kmTotal?: number
  minutosTotal?: number
  mapsUrl?: string
}> {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { success: false, error: "Fecha no válida" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  const [yy, mm, dd] = fecha.split("-").map(Number)
  const sig = new Date(Date.UTC(yy, mm - 1, dd + 1)).toISOString().slice(0, 10)
  const cols = "id, numero_pedido, cliente_nombre, cliente_empresa, cliente_telefono, nombre_evento, calle, codigo_postal, ciudad, estado, fecha_inicio, fecha_fin"
  const noCancel = "(cancelado,cancelada,borrador)"
  const [ent, rec] = await Promise.all([
    supabase.from("pedidos").select(cols).gte("fecha_inicio", fecha).lt("fecha_inicio", sig).not("estado", "in", noCancel),
    supabase.from("pedidos").select(cols).gte("fecha_fin", fecha).lt("fecha_fin", sig).not("estado", "in", noCancel),
  ])
  const items: { tipo: "entrega" | "recogida"; p: any }[] = [
    ...((ent.data as any[]) || []).map((p) => ({ tipo: "entrega" as const, p })),
    ...((rec.data as any[]) || []).map((p) => ({ tipo: "recogida" as const, p })),
  ].slice(0, 25)
  if (items.length === 0) return { success: true, paradas: [], kmTotal: 0, minutosTotal: 0 }

  if (!sedeP) sedeP = await geo(SEDE)
  if (!sedeP) return { success: false, error: "No se pudo localizar la sede" }

  const puntos: { it: (typeof items)[number]; punto: P | null; dir: string }[] = []
  for (const it of items) {
    const dir = [it.p.calle, it.p.codigo_postal, it.p.ciudad].filter(Boolean).join(", ")
    const punto = dir ? (await geo(dir)) || (it.p.ciudad ? await geo(`${it.p.codigo_postal || ""} ${it.p.ciudad}`.trim()) : null) : null
    puntos.push({ it, punto, dir })
  }

  // Vecino más próximo desde la sede
  const pend = puntos.filter((x) => x.punto)
  const sinLoc = puntos.filter((x) => !x.punto)
  const orden: typeof puntos = []
  let actual: P = sedeP
  const kmAnt: number[] = []
  while (pend.length) {
    let mejor = 0
    let d = Infinity
    pend.forEach((x, i) => {
      const dd = km(actual, x.punto!)
      if (dd < d) {
        d = dd
        mejor = i
      }
    })
    const [sig] = pend.splice(mejor, 1)
    orden.push(sig)
    kmAnt.push(d * 1.3)
    actual = sig.punto!
  }

  // Distancia y tiempo reales por carretera (sede → paradas → sede)
  let kmTotal = kmAnt.reduce((a, b) => a + b, 0) + (orden.length ? km(actual, sedeP) * 1.3 : 0)
  let minutos = Math.round((kmTotal / 45) * 60)
  if (orden.length) {
    try {
      const coords = [sedeP, ...orden.map((o) => o.punto!), sedeP].map((p) => `${p.lon},${p.lat}`).join(";")
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=false`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) })
      const j: any = r.ok ? await r.json() : null
      if (j?.routes?.[0]) {
        kmTotal = j.routes[0].distance / 1000
        minutos = Math.round(j.routes[0].duration / 60)
      }
    } catch {}
  }

  const paradas: Parada[] = [...orden, ...sinLoc].map((x, i) => ({
    tipo: x.it.tipo,
    orden: i + 1,
    pedidoId: x.it.p.id,
    numero: x.it.p.numero_pedido || "",
    cliente: x.it.p.cliente_nombre || x.it.p.cliente_empresa || "",
    telefono: x.it.p.cliente_telefono || "",
    evento: x.it.p.nombre_evento || "",
    direccion: x.dir,
    localizada: !!x.punto,
    kmDesdeAnterior: x.punto && i < kmAnt.length ? Math.round(kmAnt[i] * 10) / 10 : undefined,
  }))

  const dirs = paradas.filter((p) => p.localizada && p.direccion).map((p) => encodeURIComponent(p.direccion))
  const mapsUrl = dirs.length
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(SEDE)}&destination=${encodeURIComponent(SEDE)}&waypoints=${dirs.join("%7C")}&travelmode=driving`
    : undefined

  return { success: true, paradas, kmTotal: Math.round(kmTotal * 10) / 10, minutosTotal: minutos, mapsUrl }
}

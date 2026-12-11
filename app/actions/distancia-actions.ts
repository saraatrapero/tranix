"use server"

import { exigirModulo } from "@/lib/auth-helpers"

// Sede de Tranix: punto de salida de las entregas. Se puede cambiar con TRANIX_SEDE_DIRECCION.
const SEDE_DIRECCION = process.env.TRANIX_SEDE_DIRECCION || "Km 10, M-506, 28942 Fuenlabrada, Madrid, España"
const UA = "Tranix/1.0 (gestion de alquileres)"

type Punto = { lat: number; lon: number }
let cacheSede: Punto | null = null

async function geocodificar(q: string): Promise<Punto | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "es" }, signal: AbortSignal.timeout(8000) })
  if (!res.ok) return null
  const j: any[] = await res.json()
  return j?.[0] ? { lat: Number(j[0].lat), lon: Number(j[0].lon) } : null
}

function haversineKm(a: Punto, b: Punto) {
  const R = 6371
  const rad = (x: number) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export async function calcularDistanciaEntrega(direccion: string): Promise<{
  success: boolean
  error?: string
  km?: number
  minutos?: number
  metodo?: "carretera" | "aproximada"
  origen?: string
  tarifaKm?: number
}> {
  const __auth = await exigirModulo(["pedidos", "reservas"], "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }

  const destinoTxt = (direccion || "").trim()
  if (destinoTxt.length < 6) return { success: false, error: "Falta la dirección de entrega" }

  try {
    if (!cacheSede) cacheSede = await geocodificar(SEDE_DIRECCION)
    if (!cacheSede) return { success: false, error: "No se pudo localizar la sede de Tranix" }

    let destino = await geocodificar(destinoTxt)
    if (!destino) {
      // Reintento solo con código postal + ciudad
      const m = destinoTxt.match(/\b\d{5}\b.*$/)
      if (m) destino = await geocodificar(m[0])
    }
    if (!destino) return { success: false, error: "No se pudo localizar la dirección de entrega. Revísala o escribe los km a mano." }

    const tarifaKm = Number(process.env.TRANSPORTE_COSTE_KM) || 0.5
    const origen = SEDE_DIRECCION

    try {
      const r = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${cacheSede.lon},${cacheSede.lat};${destino.lon},${destino.lat}?overview=false`,
        { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) },
      )
      if (r.ok) {
        const j: any = await r.json()
        const ruta = j?.routes?.[0]
        if (ruta) {
          return { success: true, km: Math.round((ruta.distance / 1000) * 10) / 10, minutos: Math.round(ruta.duration / 60), metodo: "carretera", origen, tarifaKm }
        }
      }
    } catch {}

    // Alternativa: línea recta × 1,3 (aproximación de carretera)
    return { success: true, km: Math.round(haversineKm(cacheSede, destino) * 1.3 * 10) / 10, metodo: "aproximada", origen, tarifaKm }
  } catch {
    return { success: false, error: "No se pudo calcular la distancia ahora. Escribe los km a mano." }
  }
}

/**
 * Normaliza lo que mandan las balizas / plataformas GPS a un formato único.
 * Formatos admitidos:
 *  - OsmAnd (protocolo estándar de Traccar): GET ?id=IMEI&lat=..&lon=..&timestamp=..&speed=(nudos)&bearing=..&altitude=..&batt=..&ignition=..
 *  - Traccar "forward" (JSON): { position: {...}, device: {...} }
 *  - JSON genérico: { device_id|imei|id, lat, lng|lon, speed_kmh, heading, timestamp, ignition, odometer_m, battery }
 *  - Lotes: array de cualquiera de los anteriores.
 */
export interface PosicionEntrante {
  dispositivo: string
  ts: Date
  lat: number
  lng: number
  velocidad_kmh: number | null
  rumbo: number | null
  altitud: number | null
  precision_m: number | null
  bateria: number | null
  encendido: boolean | null
  odometro_m: number | null
}

const num = (v: any): number | null => {
  if (v === null || v === undefined || v === "") return null
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."))
  return Number.isFinite(n) ? n : null
}
const bool = (v: any): boolean | null => {
  if (v === null || v === undefined || v === "") return null
  if (typeof v === "boolean") return v
  const s = String(v).toLowerCase()
  if (["1", "true", "on", "yes", "si"].includes(s)) return true
  if (["0", "false", "off", "no"].includes(s)) return false
  return null
}

function fecha(v: any): Date | null {
  if (v === null || v === undefined || v === "") return null
  const n = num(v)
  if (n !== null && /^\d+(\.\d+)?$/.test(String(v).trim())) {
    // epoch en segundos o milisegundos
    return new Date(n > 1e12 ? n : n * 1000)
  }
  const d = new Date(String(v))
  return isNaN(d.getTime()) ? null : d
}

const NUDOS_A_KMH = 1.852

export function normalizarPosicion(o: any): PosicionEntrante | null {
  if (!o || typeof o !== "object") return null
  // Traccar forward
  const pos = o.position && typeof o.position === "object" ? o.position : o
  const dev = o.device && typeof o.device === "object" ? o.device : {}
  const attr = (pos.attributes && typeof pos.attributes === "object" ? pos.attributes : {}) as Record<string, any>

  const dispositivo = String(
    dev.uniqueId ?? pos.uniqueId ?? pos.device_id ?? pos.deviceId ?? pos.imei ?? pos.id ?? pos.device ?? "",
  ).trim()
  const lat = num(pos.lat ?? pos.latitude)
  const lng = num(pos.lng ?? pos.lon ?? pos.long ?? pos.longitude)
  if (!dispositivo || lat === null || lng === null) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) return null

  const kmh = num(pos.speed_kmh)
  const nudos = num(pos.speed)
  const ts = fecha(pos.timestamp ?? pos.time ?? pos.fixTime ?? pos.deviceTime ?? pos.ts) ?? new Date()

  return {
    dispositivo,
    ts,
    lat,
    lng,
    velocidad_kmh: kmh !== null ? kmh : nudos !== null ? Math.round(nudos * NUDOS_A_KMH * 10) / 10 : null,
    rumbo: num(pos.bearing ?? pos.heading ?? pos.course),
    altitud: num(pos.altitude ?? pos.alt),
    precision_m: num(pos.accuracy ?? pos.hdop),
    bateria: num(pos.batt ?? pos.battery ?? attr.batteryLevel ?? attr.battery),
    encendido: bool(pos.ignition ?? attr.ignition),
    odometro_m: ((): number | null => {
      const m = num(pos.odometer_m ?? attr.totalDistance)
      return m !== null ? Math.round(m) : null
    })(),
  }
}

export function normalizarEntrada(body: any, query: Record<string, string>): PosicionEntrante[] {
  const lista = Array.isArray(body) ? body : body && typeof body === "object" && Object.keys(body).length ? [body] : []
  const out: PosicionEntrante[] = []
  for (const x of lista) {
    const p = normalizarPosicion(x)
    if (p) out.push(p)
  }
  if (out.length === 0 && (query.lat || query.latitude)) {
    const p = normalizarPosicion({ ...query })
    if (p) out.push(p)
  }
  return out
}

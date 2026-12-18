/** Utilidades geográficas (sin dependencias). */
const R = 6371000
const rad = (g: number) => (g * Math.PI) / 180

/** Distancia en metros entre dos puntos (haversine). */
export function distanciaM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export interface PuntoGps {
  ts: string
  lat: number
  lng: number
  velocidad_kmh: number | null
}

export interface ParadaGps {
  desde: string
  hasta: string
  minutos: number
  lat: number
  lng: number
}

export interface ResumenRuta {
  km: number
  minMovimiento: number
  minParado: number
  velMax: number
  paradas: ParadaGps[]
}

const VEL_PARADO = 3 // km/h por debajo de la cual se considera parado
const MIN_PARADA = 5 // minutos mínimos para contar como parada

/** Km recorridos, tiempos y paradas a partir de una secuencia de posiciones ordenada por fecha. */
export function resumirRuta(puntos: PuntoGps[]): ResumenRuta {
  let km = 0
  let minMov = 0
  let minPar = 0
  let velMax = 0
  const paradas: ParadaGps[] = []
  let ini: PuntoGps | null = null
  let ult: PuntoGps | null = null
  const cerrar = () => {
    if (ini && ult) {
      const min = (new Date(ult.ts).getTime() - new Date(ini.ts).getTime()) / 60000
      if (min >= MIN_PARADA) paradas.push({ desde: ini.ts, hasta: ult.ts, minutos: Math.round(min), lat: ini.lat, lng: ini.lng })
    }
    ini = null
    ult = null
  }
  for (let i = 0; i < puntos.length; i++) {
    const p = puntos[i]
    velMax = Math.max(velMax, p.velocidad_kmh ?? 0)
    if (i > 0) {
      const q = puntos[i - 1]
      const dt = (new Date(p.ts).getTime() - new Date(q.ts).getTime()) / 60000
      const d = distanciaM(q, p)
      // saltos de más de 30 min sin datos no cuentan como recorrido
      if (dt > 0 && dt <= 30) {
        const kmh = (d / 1000) / (dt / 60)
        if (kmh < 200) km += d / 1000
        const parado = (p.velocidad_kmh ?? kmh) < VEL_PARADO && d < 60
        parado ? (minPar += dt) : (minMov += dt)
      }
    }
    const parado = (p.velocidad_kmh ?? 0) < VEL_PARADO
    if (parado) {
      if (!ini) ini = p
      ult = p
    } else cerrar()
  }
  cerrar()
  return { km: Math.round(km * 10) / 10, minMovimiento: Math.round(minMov), minParado: Math.round(minPar), velMax: Math.round(velMax), paradas }
}

/** Minutos que lleva parado el vehículo (hacia atrás desde la última posición). */
export function minutosParado(puntos: PuntoGps[]): number {
  if (!puntos.length) return 0
  const ult = puntos[puntos.length - 1]
  let desde = ult
  for (let i = puntos.length - 1; i >= 0; i--) {
    const p = puntos[i]
    if ((p.velocidad_kmh ?? 0) >= VEL_PARADO || distanciaM(p, ult) > 80) break
    desde = p
  }
  return (new Date(ult.ts).getTime() - new Date(desde.ts).getTime()) / 60000
}

/** Día (AAAA-MM-DD) en hora de Madrid. */
export const hoyMadrid = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d)

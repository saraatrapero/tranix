// Motor de rutas: orden óptimo de paradas con ventanas horarias y tráfico según la hora del día.
// Funciones puras (sin red) para poder probarlas.

export interface ParadaRuta {
  id: string
  ventanaIni?: number // minutos desde medianoche
  ventanaFin?: number
  servicioMin: number
}

export interface DetalleParada {
  idx: number // posición en `paradas`
  llegada: number
  salida: number
  viajeMin: number
  esperaMin: number
  tardeMin: number
}

/** "09:00", "9:30 - 11:00", "mañana", "tarde" → ventana en minutos. Una sola hora = ±20 min. */
export function parseVentana(texto: unknown): { ini?: number; fin?: number } {
  const t = String(texto ?? "").toLowerCase().trim()
  if (!t) return {}
  const horas = [...t.matchAll(/(\d{1,2})\s*[:h.]\s*(\d{2})/g)].map((m) => Number(m[1]) * 60 + Number(m[2])).filter((x) => x >= 0 && x < 1440)
  if (horas.length >= 2) return { ini: Math.min(horas[0], horas[1]), fin: Math.max(horas[0], horas[1]) }
  if (horas.length === 1) return { ini: horas[0] - 20, fin: horas[0] + 20 }
  if (/ma[ñn]ana/.test(t)) return { ini: 8 * 60, fin: 14 * 60 }
  if (/tarde/.test(t)) return { ini: 15 * 60, fin: 20 * 60 }
  return {}
}

/** Multiplicador del tiempo de viaje por hora punta en el área de Madrid (estimación, no tráfico en vivo). dow: 0=domingo. */
export function factorTrafico(minuto: number, dow: number): number {
  const h = minuto / 60
  if (dow === 0) return 1
  if (dow === 6) return (h >= 11 && h < 14) || (h >= 17 && h < 21) ? 1.2 : 1
  let f = 1
  if (h >= 7 && h < 8) f = 1.4
  else if (h >= 8 && h < 9.5) f = 1.7
  else if (h >= 9.5 && h < 13.5) f = 1.15
  else if (h >= 13.5 && h < 15.5) f = 1.3
  else if (h >= 15.5 && h < 17.5) f = 1.15
  else if (h >= 17.5 && h < 20.5) f = 1.7
  if (dow === 5 && h >= 14 && h < 22) f += 0.15 // viernes: salidas de la ciudad
  return f
}

/** Multiplicador del tiempo de viaje según el minuto del día (por defecto, la estimación de hora punta). */
export type FactorFn = (minuto: number) => number

export function simular(
  orden: number[],
  paradas: ParadaRuta[],
  dur: number[][], // dur[0] = sede; dur[i+1] = parada i (minutos sin tráfico)
  salida: number,
  dow: number,
  factor: FactorFn = (m) => factorTrafico(m, dow),
) {
  let t = salida
  let pos = 0
  let tarde = 0
  const detalle: DetalleParada[] = []
  for (const i of orden) {
    const p = paradas[i]
    const viaje = dur[pos][i + 1] * factor(t)
    t += viaje
    const llegada = t
    let espera = 0
    if (p.ventanaIni !== undefined && t < p.ventanaIni) {
      espera = p.ventanaIni - t
      t = p.ventanaIni
    }
    const tardeMin = p.ventanaFin !== undefined && llegada > p.ventanaFin ? llegada - p.ventanaFin : 0
    tarde += tardeMin
    detalle.push({ idx: i, llegada, salida: t + p.servicioMin, viajeMin: viaje, esperaMin: espera, tardeMin })
    t += p.servicioMin
    pos = i + 1
  }
  const vuelta = dur[pos][0] * factor(t)
  const fin = t + vuelta
  return { detalle, fin, tarde, vuelta, coste: fin - salida + 8 * tarde }
}

function permutaciones(n: number, cb: (o: number[]) => void) {
  const a = Array.from({ length: n }, (_, i) => i)
  const rec = (k: number) => {
    if (k === n) return cb(a.slice())
    for (let i = k; i < n; i++) {
      ;[a[k], a[i]] = [a[i], a[k]]
      rec(k + 1)
      ;[a[k], a[i]] = [a[i], a[k]]
    }
  }
  rec(0)
}

/** Mejor orden: exacto hasta 8 paradas; con más, heurística (inicio por ventana + búsqueda local). */
export function optimizar(paradas: ParadaRuta[], dur: number[][], salida: number, dow: number, factor?: FactorFn): number[] {
  const n = paradas.length
  if (n <= 1) return paradas.map((_, i) => i)
  const coste = (o: number[]) => simular(o, paradas, dur, salida, dow, factor).coste
  if (n <= 8) {
    let mejor: number[] = []
    let c = Infinity
    permutaciones(n, (o) => {
      const x = coste(o)
      if (x < c) {
        c = x
        mejor = o
      }
    })
    return mejor
  }
  let orden = paradas
    .map((p, i) => ({ i, k: p.ventanaFin ?? p.ventanaIni ?? 1e6 + dur[0][i + 1] }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.i)
  let actual = coste(orden)
  for (let it = 0; it < 60; it++) {
    let mejora = false
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (a === b) continue
        const o = orden.slice()
        const [x] = o.splice(a, 1)
        o.splice(b, 0, x)
        const c = coste(o)
        if (c < actual - 1e-6) {
          orden = o
          actual = c
          mejora = true
        }
      }
    }
    if (!mejora) break
  }
  return orden
}

export const hhmm = (min: number) => {
  const m = Math.max(0, Math.round(min))
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
}

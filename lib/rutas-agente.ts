// Agente de rutas: tráfico aprendido de la flota, mejor hora de salida y reparto entre conductores.
// Funciones puras (sin red ni base de datos) para poder probarlas.
import { factorTrafico, optimizar, simular, type FactorFn, type ParadaRuta } from "./ruta-optima"

/* ------------------------------------------------------------------ */
/* Tráfico aprendido de las posiciones GPS de la propia flota          */
/* ------------------------------------------------------------------ */

export interface CeldaTrafico {
  factor: number // >= 1: cuánto más lento que en circulación fluida
  n: number // muestras
}
export type TablaTrafico = Record<string, CeldaTrafico>

const tipoDia = (dow: number) => (dow === 0 ? "dom" : dow === 6 ? "sab" : dow === 5 ? "vie" : "lab")
const clave = (dow: number, hora: number) => `${tipoDia(dow)}-${hora}`

/** Hora y día de la semana en Madrid de un instante ISO. */
function relojMadrid(iso: string): { hora: number; dow: number } | null {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  const partes = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false, weekday: "short" }).formatToParts(d)
  const h = Number(partes.find((p) => p.type === "hour")?.value)
  const w = partes.find((p) => p.type === "weekday")?.value
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(String(w))
  return Number.isFinite(h) && dow >= 0 ? { hora: h % 24, dow } : null
}

/**
 * Aprende cuánto se ralentiza el tráfico por franja a partir de velocidades reales (km/h) de los camiones.
 * Solo cuentan muestras en movimiento (>= 8 km/h). La referencia "fluido" es la media de las 3 franjas más rápidas con datos suficientes.
 */
export function calibrarTrafico(muestras: { ts: string; v: number }[], minMuestras = 30): TablaTrafico {
  const acc: Record<string, { suma: number; n: number }> = {}
  for (const m of muestras) {
    if (!(m.v >= 8 && m.v <= 140)) continue
    const r = relojMadrid(m.ts)
    if (!r) continue
    const k = clave(r.dow, r.hora)
    const a = (acc[k] ||= { suma: 0, n: 0 })
    a.suma += m.v
    a.n++
  }
  const medias = Object.entries(acc).filter(([, a]) => a.n >= minMuestras).map(([k, a]) => ({ k, v: a.suma / a.n }))
  if (medias.length < 4) return {}
  const ref = medias.map((x) => x.v).sort((a, b) => b - a).slice(0, 3).reduce((s, x) => s + x, 0) / 3
  const tabla: TablaTrafico = {}
  for (const [k, a] of Object.entries(acc)) {
    if (a.n < 5) continue
    tabla[k] = { factor: Math.min(3, Math.max(1, ref / (a.suma / a.n))), n: a.n }
  }
  return tabla
}

/** Factor de tráfico: mezcla de la estimación genérica de hora punta con lo aprendido (más peso cuantas más muestras). */
export function construirFactor(tabla: TablaTrafico | null | undefined, dow: number, ancla?: { minuto: number; factorReal: number }): FactorFn {
  const base: FactorFn = (minuto) => {
    const prior = factorTrafico(minuto, dow)
    const c = tabla?.[clave(dow, Math.floor((((minuto % 1440) + 1440) % 1440) / 60))]
    if (!c) return prior
    const w = c.n / (c.n + 150)
    return Math.min(3, Math.max(0.9, prior * (1 - w) + c.factor * w))
  }
  if (!ancla) return base
  // Con una medida de tráfico real a una hora (proveedor en vivo), se escala el resto del día respecto a ella
  const k = ancla.factorReal / base(ancla.minuto)
  return (minuto) => Math.min(3.5, Math.max(0.9, base(minuto) * k))
}

/* ------------------------------------------------------------------ */
/* Optimización de un conjunto de paradas                              */
/* ------------------------------------------------------------------ */

export interface Entorno {
  paradas: ParadaRuta[] // índice global
  dur: number[][] // dur[0] = sede, dur[i+1] = parada i
  dow: number
  factor: FactorFn
}

/** Optimiza el orden de un subconjunto de paradas (índices globales). */
export function ordenarSubconjunto(idxs: number[], env: Entorno, salida: number): number[] {
  if (idxs.length <= 1) return idxs.slice()
  const n = idxs.length
  const sub = idxs.map((g) => env.paradas[g])
  const pts = [0, ...idxs.map((g) => g + 1)]
  const dur = pts.map((a) => pts.map((b) => env.dur[a][b]))
  return optimizar(sub, dur, salida, env.dow, env.factor).map((i) => idxs[i])
}

/** Simula un orden de índices globales. */
export function simularOrden(orden: number[], env: Entorno, salida: number) {
  return simular(orden, env.paradas, env.dur, salida, env.dow, env.factor)
}

export interface MejorSalida {
  salida: number
  orden: number[]
  coste: number
  tarde: number
  fin: number
}

/** Busca la hora de salida (cada `paso` min entre `desde` y `hasta`) que minimiza tiempo total + retrasos. */
export function mejorSalida(idxs: number[], env: Entorno, desde: number, hasta: number, paso = 10): MejorSalida {
  const ordenBase = ordenarSubconjunto(idxs, env, desde)
  let mejor: MejorSalida | null = null
  for (let s = desde; s <= hasta; s += paso) {
    const sim = simularOrden(ordenBase, env, s)
    // preferimos menos retraso, luego menos tiempo total (conducción + esperas), luego salir más tarde
    const mejora = !mejor || sim.tarde < mejor.tarde - 0.5 || (Math.abs(sim.tarde - mejor.tarde) <= 0.5 && sim.fin - s < mejor.fin - mejor.salida - 0.5)
    if (mejora) mejor = { salida: s, orden: ordenBase, coste: sim.coste, tarde: sim.tarde, fin: sim.fin }
  }
  // Reoptimizar el orden con la mejor salida
  const o2 = ordenarSubconjunto(idxs, env, mejor!.salida)
  const s2 = simularOrden(o2, env, mejor!.salida)
  if (s2.coste < mejor!.coste - 0.5) mejor = { salida: mejor!.salida, orden: o2, coste: s2.coste, tarde: s2.tarde, fin: s2.fin }
  return mejor!
}

/* ------------------------------------------------------------------ */
/* Reparto entre conductores (inserción más barata)                    */
/* ------------------------------------------------------------------ */

export interface ResultadoReparto {
  rutas: Map<string, number[]> // conductor → orden de índices globales
}

/**
 * Reparte paradas entre conductores. `fijas` son paradas que ya tienen conductor (se respetan).
 * Las libres se insertan una a una donde menos aumentan el tiempo total y los retrasos, equilibrando la carga.
 */
export function repartir(
  libres: number[],
  fijas: Map<string, number[]>,
  conductores: string[],
  env: Entorno,
  salida: number,
  maxParadas = 12,
): ResultadoReparto {
  const rutas = new Map<string, number[]>()
  for (const c of conductores) rutas.set(c, ordenarSubconjunto(fijas.get(c) || [], env, salida))
  const costeRuta = (o: number[]) => (o.length ? simularOrden(o, env, salida).coste : 0)
  const urgencia = (g: number) => env.paradas[g].ventanaFin ?? env.paradas[g].ventanaIni ?? 1e6 + env.dur[0][g + 1]
  const cola = libres.slice().sort((a, b) => urgencia(a) - urgencia(b))
  const costes = new Map<string, number>(conductores.map((c) => [c, costeRuta(rutas.get(c)!)]))
  for (const g of cola) {
    let mejor: { c: string; orden: number[]; puntos: number; nuevo: number } | null = null
    for (const c of conductores) {
      const actual = rutas.get(c)!
      if (actual.length >= maxParadas) continue
      const base = costes.get(c)!
      const otrosMax = Math.max(0, ...conductores.filter((x) => x !== c).map((x) => costes.get(x)!))
      for (let pos = 0; pos <= actual.length; pos++) {
        const o = [...actual.slice(0, pos), g, ...actual.slice(pos)]
        const nuevo = costeRuta(o)
        // prioriza que la ruta más larga (la que acaba más tarde) sea lo más corta posible y, a igualdad, el menor aumento total
        const puntos = Math.max(nuevo, otrosMax) + 0.4 * (nuevo - base)
        if (!mejor || puntos < mejor.puntos) mejor = { c, orden: o, puntos, nuevo }
      }
    }
    if (mejor) {
      rutas.set(mejor.c, mejor.orden)
      costes.set(mejor.c, mejor.nuevo)
    }
  }
  // Afinar el orden de cada ruta
  for (const [c, o] of rutas) rutas.set(c, ordenarSubconjunto(o, env, salida))
  return { rutas }
}

/** Fecha AAAA-MM-DD → día de la semana (0 = domingo). */
export const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay()

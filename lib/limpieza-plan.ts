/** Plan de limpiezas de un pedido/reserva: frecuencia -> fechas de realización de cada limpieza. */
export type FrecuenciaLimpieza = "sin_definir" | "diaria" | "semanal" | "mensual" | "fecha"

export const ETIQUETA_FRECUENCIA: Record<FrecuenciaLimpieza, string> = {
  sin_definir: "Sin definir (la pondré más adelante)",
  diaria: "Diaria",
  semanal: "Semanal",
  mensual: "Mensual",
  fecha: "Fecha concreta",
}

const MAX_LIMPIEZAS = 200
const ISO = /^\d{4}-\d{2}-\d{2}$/

const aUTC = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const aISO = (d: Date) => d.toISOString().slice(0, 10)

function sumarDias(iso: string, n: number) {
  const d = aUTC(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return aISO(d)
}

/** Suma meses respetando fin de mes (31 ene + 1 mes = 28/29 feb). */
function sumarMeses(iso: string, n: number) {
  const d = aUTC(iso)
  const dia = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ultimo))
  return aISO(d)
}

/**
 * Fechas de las limpiezas.
 *  - diaria/semanal/mensual: desde `primera` (por defecto el inicio) hasta `fin`, ambos incluidos.
 *  - fecha: las fechas concretas elegidas.
 *  - sin_definir: ninguna (se fijarán más adelante en Servicios).
 */
export function generarFechasLimpieza(freq: FrecuenciaLimpieza, inicio: string, fin: string, primera?: string, fechasConcretas: string[] = []): string[] {
  if (freq === "sin_definir") return []
  if (freq === "fecha") return [...new Set(fechasConcretas.filter((f) => ISO.test(f)))].sort().slice(0, MAX_LIMPIEZAS)
  const desde = primera && ISO.test(primera) ? primera : inicio
  if (!ISO.test(desde) || !ISO.test(fin) || desde > fin) return []
  const out: string[] = []
  for (let i = 0; i < MAX_LIMPIEZAS; i++) {
    const f = freq === "diaria" ? sumarDias(desde, i) : freq === "semanal" ? sumarDias(desde, 7 * i) : sumarMeses(desde, i)
    if (f > fin) break
    out.push(f)
  }
  return out
}

/** Columnas de plan que se guardan junto al extra de limpieza (vacío si no es una limpieza programada). */
export function planDeExtra(extra: any): { limpieza_frecuencia?: string; limpieza_fechas?: string[] | null } {
  if (!extra?.limpieza_frecuencia) return {}
  return {
    limpieza_frecuencia: String(extra.limpieza_frecuencia),
    limpieza_fechas: Array.isArray(extra.limpieza_fechas) && extra.limpieza_fechas.length ? extra.limpieza_fechas : null,
  }
}

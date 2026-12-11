import { claveFamilia } from "./familias"

export type OrdenAgrupacion = "cliente-az" | "cliente-za" | "reciente" | "antigua" | "importe-desc" | "importe-asc"

export interface GrupoCliente<T> {
  clave: string
  nombre: string
  items: T[]
}

export interface OpcionesAgrupacion<T> {
  orden?: OrdenAgrupacion
  getFecha?: (i: T) => unknown
  getImporte?: (i: T) => number
}

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" })

const ts = (v: unknown) => {
  const t = v ? new Date(v as any).getTime() : NaN
  return Number.isNaN(t) ? 0 : t
}

/**
 * Agrupa reservas/pedidos por cliente y ordena según `orden`
 * (como el "Ordenar por" de las carpetas de Windows). Los clientes sin nombre
 * van siempre al final. El criterio se aplica a los clientes y a lo que hay dentro.
 */
export function agruparPorCliente<T>(
  items: T[],
  getNombre: (i: T) => unknown,
  { orden = "cliente-az", getFecha = () => 0, getImporte = () => 0 }: OpcionesAgrupacion<T> = {},
): GrupoCliente<T>[] {
  const mapa = new Map<string, GrupoCliente<T>>()
  for (const it of items) {
    const raw = String(getNombre(it) ?? "").trim().replace(/\s+/g, " ")
    const clave = raw ? claveFamilia(raw) : ""
    const g = mapa.get(clave) ?? { clave, nombre: raw || "Sin cliente", items: [] }
    g.items.push(it)
    mapa.set(clave, g)
  }
  const grupos = [...mapa.values()]

  const cmpItem = (a: T, b: T) => {
    switch (orden) {
      case "antigua": return ts(getFecha(a)) - ts(getFecha(b))
      case "importe-desc": return getImporte(b) - getImporte(a)
      case "importe-asc": return getImporte(a) - getImporte(b)
      default: return ts(getFecha(b)) - ts(getFecha(a)) // lo más reciente arriba
    }
  }
  for (const g of grupos) g.items.sort(cmpItem)

  const maxF = (g: GrupoCliente<T>) => Math.max(...g.items.map((i) => ts(getFecha(i))))
  const minF = (g: GrupoCliente<T>) => Math.min(...g.items.map((i) => ts(getFecha(i))))
  const suma = (g: GrupoCliente<T>) => g.items.reduce((s, i) => s + getImporte(i), 0)

  grupos.sort((a, b) => {
    if (!a.clave) return 1
    if (!b.clave) return -1
    switch (orden) {
      case "cliente-za": return collator.compare(b.nombre, a.nombre)
      case "reciente": return maxF(b) - maxF(a)
      case "antigua": return minF(a) - minF(b)
      case "importe-desc": return suma(b) - suma(a)
      case "importe-asc": return suma(a) - suma(b)
      default: return collator.compare(a.nombre, b.nombre)
    }
  })
  return grupos
}

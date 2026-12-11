import { claveFamilia } from "./familias"

export interface GrupoCliente<T> {
  clave: string
  nombre: string
  items: T[]
}

/**
 * Agrupa reservas/pedidos por cliente. Clientes por orden alfabético
 * ("Sin cliente" al final); dentro de cada cliente se conserva el orden recibido.
 */
export function agruparPorCliente<T>(items: T[], getNombre: (i: T) => unknown): GrupoCliente<T>[] {
  const mapa = new Map<string, GrupoCliente<T>>()
  for (const it of items) {
    const raw = String(getNombre(it) ?? "").trim().replace(/\s+/g, " ")
    const clave = raw ? claveFamilia(raw) : ""
    const nombre = raw || "Sin cliente"
    const g = mapa.get(clave) ?? { clave, nombre, items: [] }
    g.items.push(it)
    mapa.set(clave, g)
  }
  const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" })
  return [...mapa.values()].sort((a, b) => {
    if (!a.clave) return 1
    if (!b.clave) return -1
    return collator.compare(a.nombre, b.nombre)
  })
}

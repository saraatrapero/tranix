/**
 * Agrupación de artículos por familia (módulos, vallas, WC, ...).
 * La familia es el campo `categoria` del artículo. Las variantes de escritura
 * ("Vallas", "vallas ", "VALLAS") se unen en una sola familia.
 */

export const SIN_FAMILIA = "Sin familia"

export interface GrupoFamilia<T> {
  /** clave normalizada (minúsculas, sin acentos ni espacios sobrantes) */
  clave: string
  /** nombre a mostrar */
  nombre: string
  articulos: T[]
}

export function claveFamilia(categoria: unknown): string {
  const limpio = String(categoria ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
  return limpio || "__sin_familia__"
}

function nombreVisible(categoria: unknown): string {
  const t = String(categoria ?? "").trim().replace(/\s+/g, " ")
  if (!t) return SIN_FAMILIA
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" })

/**
 * Agrupa por familia. Familias ordenadas alfabéticamente ("Sin familia" al final);
 * dentro de cada familia, artículos ordenados por nombre (orden natural: "Valla 2" < "Valla 10").
 */
export function agruparPorFamilia<T>(
  articulos: T[],
  getCategoria: (a: T) => unknown,
  getNombre: (a: T) => string,
): GrupoFamilia<T>[] {
  const mapa = new Map<string, GrupoFamilia<T>>()
  for (const a of articulos) {
    const cat = getCategoria(a)
    const clave = claveFamilia(cat)
    let g = mapa.get(clave)
    if (!g) {
      g = { clave, nombre: nombreVisible(cat), articulos: [] }
      mapa.set(clave, g)
    }
    g.articulos.push(a)
  }
  const grupos = [...mapa.values()]
  for (const g of grupos) g.articulos.sort((x, y) => collator.compare(getNombre(x), getNombre(y)))
  grupos.sort((a, b) => {
    if (a.clave === "__sin_familia__") return 1
    if (b.clave === "__sin_familia__") return -1
    return collator.compare(a.nombre, b.nombre)
  })
  return grupos
}

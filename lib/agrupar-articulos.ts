/** Clave para agrupar artículos "iguales": nombre sin tildes/mayúsculas, sin "(copia)" ni numeración final. */
export function claveGrupoArticulo(nombre: string, categoria?: string): string {
  const base = (nombre || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\(\s*copia\s*\)/g, "")
    .replace(/[\s\-_#.]*\d+\s*$/g, "") // "Silla 12", "Silla-012", "Silla #3"
    .replace(/\s+/g, " ")
    .trim()
  return `${(categoria || "").toLowerCase()}|${base}`
}

export interface GrupoArticulos<T> {
  clave: string
  nombre: string
  miembros: T[]
}

/** Agrupa conservando el orden de aparición; los miembros se ordenan de forma natural por código/nombre. */
export function agruparArticulosIguales<T extends { nombre: string; categoria?: string; codigo?: string }>(
  items: T[],
): GrupoArticulos<T>[] {
  const mapa = new Map<string, GrupoArticulos<T>>()
  for (const it of items) {
    const clave = claveGrupoArticulo(it.nombre, it.categoria)
    let g = mapa.get(clave)
    if (!g) {
      g = { clave, nombre: it.nombre, miembros: [] }
      mapa.set(clave, g)
    }
    g.miembros.push(it)
  }
  for (const g of mapa.values()) {
    g.miembros.sort((a, b) =>
      `${a.codigo || ""} ${a.nombre}`.localeCompare(`${b.codigo || ""} ${b.nombre}`, "es", { numeric: true, sensitivity: "base" }),
    )
    // El nombre del bloque es el del primer miembro sin numeración final
    g.nombre = g.miembros[0].nombre.replace(/\(\s*copia\s*\)/gi, "").replace(/[\s\-_#.]*\d+\s*$/g, "").trim() || g.miembros[0].nombre
  }
  return Array.from(mapa.values())
}

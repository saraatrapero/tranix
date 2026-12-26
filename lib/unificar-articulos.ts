/** Unificar artículos: qué unidades salen de cada uno y con qué número. */

export interface ArticuloOrigen {
  id: string
  codigo: string
  nombre: string
  stock: number
  unidades: { id: string; codigo: string; estado: string }[]
}

export interface UnidadPropuesta {
  articulo_id: string
  entidad_id: string | null
  /** Referencia y nombre del artículo del que viene */
  origen: string
  codigo: string
}

/** Número al final del nombre: «Sanitario recirculación 31 01» → «31 01». */
export const numeroFinal = (nombre: string) => /(?:^|\D)(\d+(?:[ \-/.]\d+)*)\s*$/.exec(nombre || "")?.[1] || ""

/** Quita ese número para proponer el nombre del conjunto. */
export const nombreSinNumero = (nombre: string) => {
  const n = numeroFinal(nombre)
  return (n ? nombre.trimEnd().slice(0, -n.length) : nombre).replace(/[\s\-_#.]+$/, "").trim() || nombre
}

const FUERA = ["vendido", "baja"]

/**
 * Una fila por unidad. Con `desde = "referencia"` conserva el código que ya tiene; con "nombre" usa el
 * número del final del nombre (útil si la referencia es automática, tipo ART-123456789).
 */
export function proponerUnidades(articulos: ArticuloOrigen[], desde: "referencia" | "nombre"): UnidadPropuesta[] {
  return articulos.flatMap((a) => {
    const nuevas = Math.max(0, a.stock - a.unidades.filter((u) => !FUERA.includes(u.estado)).length)
    const total = a.unidades.length + nuevas
    const base = (desde === "nombre" && numeroFinal(a.nombre)) || ""
    const origen = [a.codigo, a.nombre].filter(Boolean).join(" · ")
    const codigo = (i: number, actual: string) => (base ? (total === 1 ? base : `${base}-${i + 1}`) : actual)
    return [
      ...a.unidades.map((u, i) => ({ articulo_id: a.id, entidad_id: u.id, origen, codigo: codigo(i, u.codigo) })),
      ...Array.from({ length: nuevas }, (_, k) => {
        const i = a.unidades.length + k
        return { articulo_id: a.id, entidad_id: null, origen, codigo: codigo(i, total === 1 ? a.codigo : `${a.codigo}-${i + 1}`) }
      }),
    ]
  })
}

/** Números vacíos o repetidos, para señalarlos antes de unificar. */
export function codigosConflictivos(unidades: UnidadPropuesta[]): Set<string> {
  const vistos = new Map<string, number>()
  for (const u of unidades) vistos.set(u.codigo.trim(), (vistos.get(u.codigo.trim()) || 0) + 1)
  return new Set([...vistos].filter(([c, n]) => !c || n > 1).map(([c]) => c))
}

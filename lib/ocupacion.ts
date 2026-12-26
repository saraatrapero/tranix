/**
 * Qué reservas y pedidos ocupan stock. Una sola regla para el calendario de
 * disponibilidad y para la comprobación al alquilar: ocupa todo lo que no esté
 * cancelado, caducado o terminado.
 */
export const RESERVAS_QUE_NO_OCUPAN = ["cancelada", "expirada", "convertida", "convertida_a_pedido", "completada"]
export const PEDIDOS_QUE_NO_OCUPAN = ["cancelado", "cancelada", "completado", "finalizado", "devuelto", "borrador"]

/** Formato del filtro `.not(columna, "in", ...)` de Supabase. */
export const listaFiltro = (estados: string[]) => `(${estados.join(",")})`

export interface Ocupacion {
  fecha_inicio: string
  fecha_fin: string | null
  cantidad: number
}

const dia = (f: string | null | undefined) => String(f || "").slice(0, 10)

/**
 * Unidades ocupadas a la vez en el peor día. No es la suma de todos los
 * alquileres: una unidad que vuelve el día 2 puede salir otra vez el día 4. El día de
 * devolución cuenta como ocupado. Todas las ocupaciones deben solaparse con el rango.
 */
export function maximoOcupado(ocupaciones: Ocupacion[]): number {
  let maximo = 0
  // El máximo siempre se alcanza el día en que empieza algún alquiler.
  for (const { fecha_inicio } of ocupaciones) {
    const d = dia(fecha_inicio)
    const total = ocupaciones.reduce(
      (s, o) => (dia(o.fecha_inicio) <= d && dia(o.fecha_fin || o.fecha_inicio) >= d ? s + (Number(o.cantidad) || 0) : s),
      0,
    )
    maximo = Math.max(maximo, total)
  }
  return maximo
}

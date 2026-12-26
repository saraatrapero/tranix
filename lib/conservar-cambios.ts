/**
 * Lista de artículos recién leída, con las cantidades que el usuario ya había
 * cambiado en pantalla y aún no ha guardado.
 */
export function conservarCantidades<T extends { id: string; cantidad: number }>(recientes: T[], enPantalla: T[]): T[] {
  const cantidades = new Map(enPantalla.map((i) => [i.id, i.cantidad]))
  return recientes.map((i) => ({ ...i, cantidad: cantidades.get(i.id) ?? i.cantidad }))
}

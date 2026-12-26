/** Supabase devuelve como mucho 1.000 filas por petición, sin avisar de que faltan. */
export const TAM_PAGINA = 1000

/** Lee todas las filas pidiéndolas por páginas. La consulta debe llevar un orden estable. */
export async function leerPaginado<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const { data, error } = await pagina(filas.length, filas.length + TAM_PAGINA - 1)
    if (error) throw new Error(error.message)
    // Se sigue hasta una página vacía: el proyecto puede tener un tope menor de 1.000.
    if (!data || data.length === 0) return filas
    filas.push(...data)
  }
}

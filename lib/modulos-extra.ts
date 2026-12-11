/** Mensaje amable cuando falta ejecutar el script de tablas de los módulos extra. */
export function msgTabla(e: any): string | null {
  const m = String(e?.message || "")
  if (e?.code === "42P01" || /does not exist|schema cache|Could not find the table/i.test(m)) {
    return "Falta crear las tablas de este módulo: ejecuta scripts/60-modulos-extra.sql en Supabase."
  }
  return null
}

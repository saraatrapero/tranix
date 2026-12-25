/** Pantalla de carga de un módulo: esqueleto con el hueco del menú, título y filas (sin pantalla en blanco). */
export function CargaModulo({ filas = 6 }: { filas?: number }) {
  return (
    <div className="flex min-h-screen bg-background" aria-busy="true" aria-label="Cargando">
      {/* Hueco del menú lateral plegado */}
      <div className="w-16 shrink-0 border-r bg-white dark:bg-gray-950" />
      <main className="flex-1 space-y-6 p-6">
        <div className="space-y-2">
          <div className="h-8 w-56 animate-pulse rounded bg-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="h-9 w-64 animate-pulse rounded-md bg-muted" />
          <div className="h-9 w-32 animate-pulse rounded-md bg-muted" />
          <div className="h-9 w-32 animate-pulse rounded-md bg-muted" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: filas }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 rounded-lg border bg-card p-4">
              <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
              </div>
              <div className="h-6 w-20 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}

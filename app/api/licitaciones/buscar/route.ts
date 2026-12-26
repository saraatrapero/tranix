import { NextResponse } from "next/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { buscarLicitaciones, type ResultadoBusqueda } from "@/lib/licitaciones-sync"

/**
 * Busca un rato en los datos oficiales y va contando cómo avanza: una línea JSON por fichero leído y otra
 * con `fin: true`. Si no termina, hay que volver a llamar: continúa donde lo dejó.
 * Es una ruta y no una acción de servidor porque cada fichero puede tardar más de un minuto y Safari corta
 * las peticiones que pasan ese tiempo en silencio: por eso se envía una línea vacía cada pocos segundos.
 */
export const dynamic = "force-dynamic"
export const maxDuration = 300

export async function POST() {
  const auth = await exigirModulo("clientes", "editar")
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 403 })

  const codificar = new TextEncoder()
  let latido: ReturnType<typeof setInterval> | undefined
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      const enviar = (t: string) => {
        try {
          c.enqueue(codificar.encode(`${t}\n`))
        } catch {
          // se ha cerrado la pantalla: lo leído se guarda igualmente
        }
      }
      enviar("")
      latido = setInterval(() => enviar(""), 8000)
      try {
        const r = await buscarLicitaciones(100_000, (p: ResultadoBusqueda) => enviar(JSON.stringify(p)))
        enviar(JSON.stringify({ ...r, fin: true }))
      } catch (e: any) {
        console.error("[licitaciones] No se pudo buscar:", e?.message || e)
        const falta = e?.code === "42P01" || /schema cache|does not exist|Could not find the table/i.test(String(e?.message || ""))
        const error = falta ? "Falta crear las tablas: ejecuta scripts/77-licitaciones.sql y scripts/79-licitaciones-automaticas.sql en Supabase." : "No se pudieron guardar las licitaciones"
        enviar(JSON.stringify({ terminado: false, nuevas: 0, ficheros: 0, revisadoHasta: "", errores: [error], fatal: true, fin: true }))
      } finally {
        clearInterval(latido)
        try {
          c.close()
        } catch {
          // ya cerrada
        }
      }
    },
    cancel() {
      clearInterval(latido)
    },
  })
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" } })
}

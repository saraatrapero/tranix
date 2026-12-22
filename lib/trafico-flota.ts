import { createAdminClient } from "@/lib/supabase/server"
import { calibrarTrafico, type TablaTrafico } from "@/lib/rutas-agente"

let cache: { tabla: TablaTrafico; n: number; exp: number } | null = null

/** Tráfico aprendido de las posiciones GPS de la flota (últimos 60 días, caché de 6 h). Uso interno del servidor. */
export async function traficoAprendido(): Promise<{ tabla: TablaTrafico; n: number }> {
  if (cache && cache.exp > Date.now()) return cache
  const sb = createAdminClient()
  const muestras: { ts: string; v: number }[] = []
  if (sb) {
    try {
      const desde = new Date(Date.now() - 60 * 86400000).toISOString()
      for (let pag = 0; pag < 15; pag++) {
        const { data, error } = await sb.from("gps_posiciones").select("ts, velocidad_kmh").gte("ts", desde).gte("velocidad_kmh", 8).order("ts", { ascending: false }).range(pag * 1000, pag * 1000 + 999)
        if (error || !data?.length) break
        for (const r of data as any[]) muestras.push({ ts: r.ts, v: Number(r.velocidad_kmh) })
        if (data.length < 1000) break
      }
    } catch {}
  }
  cache = { tabla: calibrarTrafico(muestras), n: muestras.length, exp: Date.now() + 6 * 3600000 }
  return cache
}

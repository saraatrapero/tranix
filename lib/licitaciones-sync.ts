import { createAdminClient } from "@/lib/supabase/server"
import { normalizarLicitacion } from "@/lib/licitaciones"
import { ABIERTA, aLicitacion, FUENTES, leerPagina, modalidad, urlOficial, type Anuncio, type Modalidad, type Pagina } from "@/lib/licitaciones-oficiales"

/** La primera vez se revisan los anuncios de los últimos días indicados. */
const DIAS_INICIALES = 60
const DIA = 864e5

export interface ResultadoBusqueda {
  terminado: boolean
  nuevas: number
  /** Hasta qué fecha hacia atrás se ha llegado (ISO) */
  revisadoHasta: string
  errores: string[]
}

type Db = NonNullable<ReturnType<typeof createAdminClient>>

async function guardar(db: Db, anuncios: Anuncio[], retirados: { id: string; cuando: string }[], hoy: string): Promise<number> {
  // Un mismo anuncio puede repetirse en la página: vale el cambio más reciente
  const utiles = new Map<string, { a: Anuncio; m: Modalidad }>()
  for (const a of anuncios) {
    const m = modalidad(a)
    const otro = utiles.get(a.id)
    if (m && (!otro || otro.a.actualizado < a.actualizado)) utiles.set(a.id, { a, m })
  }
  const ids = [...new Set([...utiles.keys(), ...retirados.map((r) => r.id)])]
  if (!ids.length) return 0
  const previas = new Map<string, ReturnType<typeof normalizarLicitacion> | null>()
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("licitaciones").select("id, datos").in("id", ids.slice(i, i + 100))
    if (error) throw error
    for (const f of data || []) previas.set(f.id, f.datos ? normalizarLicitacion({ ...(f.datos as object), id: f.id }) : null)
  }

  const ahora = new Date().toISOString()
  const filas = new Map<string, any>()
  let nuevas = 0
  for (const { a, m } of utiles.values()) {
    const previa = previas.get(a.id) ?? null
    if (previa?.actualizado && previa.actualizado >= a.actualizado) continue
    // Sin guardar antes, solo interesa si aún no ha vencido (también las anuladas, para que un anuncio más antiguo no las reabra)
    const vencida = a.fin_plazo ? a.fin_plazo < hoy : !ABIERTA.includes(a.situacion)
    if (!previa && vencida) continue
    if (!previa && ABIERTA.includes(a.situacion)) nuevas++
    filas.set(a.id, { id: a.id, datos: normalizarLicitacion(aLicitacion(a, m, previa, hoy)), updated_at: ahora })
  }
  for (const r of retirados) {
    const actual = filas.get(r.id)?.datos ?? previas.get(r.id)
    if (actual && (actual.actualizado || "") < r.cuando)
      filas.set(r.id, { id: r.id, datos: { ...actual, situacion: "ANUL", actualizado: r.cuando }, updated_at: ahora })
  }
  if (filas.size) {
    const { error } = await db.from("licitaciones").upsert([...filas.values()])
    if (error) throw error
  }
  return nuevas
}

/**
 * Lee los ficheros oficiales de lo más nuevo a lo más antiguo hasta enlazar con la vez anterior.
 * Si se acaba el tiempo guarda por dónde iba, y la siguiente llamada continúa desde ahí.
 */
export async function buscarLicitaciones(presupuestoMs: number): Promise<ResultadoBusqueda> {
  const db = createAdminClient()
  if (!db) throw new Error("Supabase no configurado")
  const fin = Date.now() + presupuestoMs
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
  const r: ResultadoBusqueda = { terminado: true, nuevas: 0, revisadoHasta: "", errores: [] }

  const { data, error } = await db.from("licitaciones_busqueda").select("*")
  if (error) throw error

  for (const f of FUENTES) {
    const fila: any = (data || []).find((x: any) => x.fuente === f.id)
    const e = {
      fuente: f.id as string,
      hasta: fila?.hasta ? new Date(fila.hasta).toISOString() : new Date(Date.now() - DIAS_INICIALES * DIA).toISOString(),
      tope: fila?.tope ? new Date(fila.tope).toISOString() : (null as string | null),
      siguiente: (fila?.siguiente as string | null) ?? null,
      error: null as string | null,
      updated_at: "",
    }
    const anotar = async () => {
      e.updated_at = new Date().toISOString()
      const { error } = await db.from("licitaciones_busqueda").upsert(e)
      if (error) throw error
    }
    let completa = false
    while (!completa && Date.now() < fin) {
      const url = e.siguiente || f.url
      let p: Pagina
      try {
        const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25000) })
        if (!res.ok) {
          // El fichero intermedio ya no existe: la próxima vez se empieza de nuevo por el principio
          if (res.status === 404 || res.status === 410) e.siguiente = e.tope = null
          throw new Error(`la Plataforma ha respondido con el error ${res.status}`)
        }
        p = leerPagina(await res.text(), f.id)
      } catch (err: any) {
        e.error = `${f.nombre}: ${err?.name === "TimeoutError" ? "la Plataforma no ha respondido a tiempo" : err?.message || "no se pudo leer"}`
        r.errores.push(e.error)
        await anotar()
        break
      }
      r.nuevas += await guardar(db, p.anuncios, p.retirados, hoy)
      e.tope ??= p.hasta || null
      if (p.desde) r.revisadoHasta = p.desde
      completa = !p.siguiente || p.siguiente === url || !urlOficial(p.siguiente) || (!!p.desde && p.desde <= e.hasta)
      if (completa) {
        if (e.tope && e.tope > e.hasta) e.hasta = e.tope
        e.siguiente = e.tope = null
      } else e.siguiente = p.siguiente
      await anotar()
    }
    if (!completa) r.terminado = false
  }
  return r
}

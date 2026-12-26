import { createAdminClient } from "@/lib/supabase/server"
import { normalizarLicitacion } from "@/lib/licitaciones"
import { ABIERTA, aLicitacion, FUENTES, leerPagina, modalidad, urlOficial, type Anuncio, type Modalidad, type Pagina } from "@/lib/licitaciones-oficiales"

/** Lo más atrás que se mira, también la primera vez. */
export const DIAS_ATRAS = 30
/** El servidor de la Plataforma puede tardar más de un minuto en entregar un fichero (5-12 MB). */
const ESPERA_MS = 170_000
const DIA = 864e5

export interface ResultadoBusqueda {
  terminado: boolean
  nuevas: number
  /** Ficheros leídos en esta llamada */
  ficheros: number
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

/** Descarga un fichero. Si falla, el mensaje dice en qué punto se quedó. */
async function descargar(url: string): Promise<string> {
  const senal = AbortSignal.timeout(ESPERA_MS)
  let recibido = 0
  try {
    const res = await fetch(url, { cache: "no-store", signal: senal, headers: { accept: "application/atom+xml, application/xml;q=0.9, */*;q=0.1" } })
    if (!res.ok) throw Object.assign(new Error(`la Plataforma ha respondido con el error ${res.status}`), { estado: res.status })
    if (!res.body) return ""
    const trozos: Uint8Array[] = []
    const lector = res.body.getReader()
    for (;;) {
      const { done, value } = await lector.read()
      if (done) break
      recibido += value.length
      trozos.push(value)
    }
    return Buffer.concat(trozos).toString("utf8")
  } catch (e: any) {
    if (e?.estado) throw e
    const mb = (recibido / 1048576).toLocaleString("es-ES", { maximumFractionDigits: 1 })
    if (senal.aborted || e?.name === "TimeoutError")
      throw new Error(recibido ? `la descarga va demasiado lenta (${mb} MB recibidos)` : "la Plataforma no ha respondido a tiempo")
    const causa = e?.cause?.code || e?.code
    throw new Error(`${recibido ? `se ha cortado la descarga (${mb} MB recibidos)` : "no se pudo conectar"}${causa ? ` [${causa}]` : ""}`)
  }
}

type Fuente = (typeof FUENTES)[number]

async function leerFuente(db: Db, f: Fuente, fila: any, fin: number, hoy: string, r: ResultadoBusqueda, avisar: () => void) {
  const limite = new Date(Date.now() - DIAS_ATRAS * DIA).toISOString()
  const guardado = fila?.hasta ? new Date(fila.hasta).toISOString() : ""
  const e = {
    fuente: f.id as string,
    hasta: guardado > limite ? guardado : limite,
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
      p = leerPagina(await descargar(url), f.id)
    } catch (err: any) {
      // El fichero intermedio ya no existe: la próxima vez se empieza de nuevo por el principio
      if (err?.estado === 404 || err?.estado === 410) e.siguiente = e.tope = null
      e.error = `${f.nombre}: ${err?.message || "no se pudo leer"}`
      r.errores.push(e.error)
      await anotar()
      break
    }
    r.nuevas += await guardar(db, p.anuncios, p.retirados, hoy)
    r.ficheros++
    e.tope ??= p.hasta || null
    if (p.desde) r.revisadoHasta = p.desde
    completa = !p.siguiente || p.siguiente === url || !urlOficial(p.siguiente) || (!!p.desde && p.desde <= e.hasta)
    if (completa) {
      if (e.tope && e.tope > e.hasta) e.hasta = e.tope
      e.siguiente = e.tope = null
    } else e.siguiente = p.siguiente
    await anotar()
    avisar()
  }
  if (!completa) r.terminado = false
}

/**
 * Lee a la vez los dos ficheros oficiales, de lo más nuevo a lo más antiguo, hasta enlazar con la vez anterior.
 * Si se acaba el tiempo guarda por dónde iba, y la siguiente llamada continúa desde ahí.
 * No empieza un fichero nuevo pasado `presupuestoMs`; el que esté a medias puede tardar hasta ESPERA_MS más.
 */
export async function buscarLicitaciones(presupuestoMs: number, progreso?: (r: ResultadoBusqueda) => void): Promise<ResultadoBusqueda> {
  const db = createAdminClient()
  if (!db) throw new Error("Supabase no configurado")
  const fin = Date.now() + presupuestoMs
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
  const r: ResultadoBusqueda = { terminado: true, nuevas: 0, ficheros: 0, revisadoHasta: "", errores: [] }

  const { data, error } = await db.from("licitaciones_busqueda").select("*")
  if (error) throw error
  await Promise.all(
    FUENTES.map((f) => leerFuente(db, f, (data || []).find((x: any) => x.fuente === f.id), fin, hoy, r, () => progreso?.(r))),
  )
  return r
}

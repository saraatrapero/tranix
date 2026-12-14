/**
 * Geocodificación en el SERVIDOR (España). Todo servicio externo se llama desde aquí,
 * nunca desde el navegador: la CSP de la app bloquea esas llamadas y Nominatim exige
 * User-Agent propio (el navegador no permite fijarlo).
 *
 * Cadena de servicios, todos gratuitos y sin clave:
 *  1. CartoCiudad (IGN, oficial de España): callejero con número de portal y código postal.
 *  2. Photon (OpenStreetMap, komoot): pensado para "buscar mientras escribes".
 *  3. Nominatim (OpenStreetMap): último recurso, con 1 petición/segundo y caché.
 */

export interface DireccionResultado {
  display_name: string
  road?: string
  house_number?: string
  postcode?: string
  city?: string
  province?: string
  lat?: number
  lon?: number
  /** Id/tipo de CartoCiudad para pedir el detalle (código postal y coordenadas) al seleccionar */
  id?: string
  type?: string
  fuente: "cartociudad" | "photon" | "nominatim"
}

const UA = "Tranix/1.0 (gestion de alquileres; contacto: admin de Tranix)"
const CARTO = "https://www.cartociudad.es/geocoder/api/geocoder"
const PHOTON = "https://photon.komoot.io/api/"
const NOMINATIM = "https://nominatim.openstreetmap.org/search"
// Centro de Madrid: sesga Photon hacia la zona de trabajo de Tranix
const SESGO = { lat: 40.4168, lon: -3.7038 }

// ---------- Caché en memoria con caducidad ----------
type Entrada<T> = { v: T; exp: number }
class Cache<T> {
  private m = new Map<string, Entrada<T>>()
  constructor(private max: number, private ttlMs: number) {}
  get(k: string): T | undefined {
    const e = this.m.get(k)
    if (!e) return undefined
    if (e.exp < Date.now()) {
      this.m.delete(k)
      return undefined
    }
    return e.v
  }
  set(k: string, v: T) {
    if (this.m.size >= this.max) this.m.delete(this.m.keys().next().value as string)
    this.m.set(k, { v, exp: Date.now() + this.ttlMs })
  }
}
const cacheBusqueda = new Cache<DireccionResultado[]>(500, 60 * 60 * 1000)
const cachePunto = new Cache<{ lat: number; lon: number } | null>(3000, 7 * 24 * 60 * 60 * 1000)

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim()

async function getJSON(url: string, timeoutMs = 7000): Promise<any | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", "Accept-Language": "es" }, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" })
    if (!r.ok) return null
    return await r.json()
  } catch {
    return null
  }
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? parseFloat(v) : (v as number)
  return typeof n === "number" && Number.isFinite(n) ? n : undefined
}
const txt = (v: unknown): string => (v == null ? "" : String(v).trim())

// ---------- Parseo (funciones puras, exportadas para pruebas) ----------
export function parseCartoCiudad(r: any): DireccionResultado | null {
  if (!r || typeof r !== "object") return null
  const address = txt(r.address || r.label)
  if (!address) return null
  const portal = txt(r.portalNumber ?? r.portal)
  const primera = address.split(",")[0].trim()
  // La calle sin el número de portal (el número va en su propio campo)
  const road = portal && primera.endsWith(portal) ? primera.slice(0, -portal.length).trim().replace(/[,\s]+$/, "") : primera
  return {
    display_name: address,
    road,
    house_number: portal || undefined,
    postcode: txt(r.postalCode ?? r.cod_postal) || undefined,
    city: txt(r.muni ?? r.municipio ?? r.poblacion) || undefined,
    province: txt(r.province ?? r.provincia) || undefined,
    lat: num(r.lat),
    lon: num(r.lng ?? r.lon),
    id: txt(r.id) || undefined,
    type: txt(r.type) || undefined,
    fuente: "cartociudad",
  }
}

export function parsePhoton(f: any): DireccionResultado | null {
  const p = f?.properties
  if (!p) return null
  if (p.countrycode && String(p.countrycode).toUpperCase() !== "ES") return null
  const road = txt(p.street || p.name)
  const city = txt(p.city || p.town || p.village || p.county)
  const partes = [[road, txt(p.housenumber)].filter(Boolean).join(" "), txt(p.postcode), city, txt(p.state)].filter(Boolean)
  if (partes.length === 0) return null
  const c = f?.geometry?.coordinates
  return {
    display_name: partes.join(", "),
    road: road || undefined,
    house_number: txt(p.housenumber) || undefined,
    postcode: txt(p.postcode) || undefined,
    city: city || undefined,
    province: txt(p.state) || undefined,
    lon: Array.isArray(c) ? num(c[0]) : undefined,
    lat: Array.isArray(c) ? num(c[1]) : undefined,
    fuente: "photon",
  }
}

// ---------- Búsqueda para autocompletar ----------
export async function buscarDirecciones(q: string, limit = 8): Promise<DireccionResultado[]> {
  const consulta = q.trim().slice(0, 200)
  if (consulta.length < 3) return []
  const clave = `${norm(consulta)}|${limit}`
  const hit = cacheBusqueda.get(clave)
  if (hit) return hit

  let res: DireccionResultado[] = []

  const c = await getJSON(`${CARTO}/candidates?q=${encodeURIComponent(consulta)}&limit=${limit}&countrycodes=es`)
  const lista = Array.isArray(c) ? c : Array.isArray(c?.results) ? c.results : []
  res = lista.map(parseCartoCiudad).filter(Boolean) as DireccionResultado[]

  if (res.length === 0) {
    const p = await getJSON(`${PHOTON}?q=${encodeURIComponent(consulta)}&limit=${limit + 4}&lat=${SESGO.lat}&lon=${SESGO.lon}`)
    res = ((p?.features as any[]) || []).map(parsePhoton).filter(Boolean).slice(0, limit) as DireccionResultado[]
  }

  if (res.length > 0) cacheBusqueda.set(clave, res)
  return res
}

/** Detalle de un candidato de CartoCiudad (código postal y coordenadas exactas). */
export async function detalleCartoCiudad(id: string, type: string): Promise<DireccionResultado | null> {
  if (!/^[\w.-]{1,40}$/.test(id) || !/^[\w.-]{1,40}$/.test(type)) return null
  const j = await getJSON(`${CARTO}/find?id=${encodeURIComponent(id)}&type=${encodeURIComponent(type)}`)
  return parseCartoCiudad(Array.isArray(j) ? j[0] : j)
}

/** Municipio y provincia a partir de un código postal español. */
export async function buscarPorCP(cp: string): Promise<{ municipio: string; provincia: string } | null> {
  if (!/^\d{5}$/.test(cp.trim())) return null
  const r = await buscarDirecciones(`${cp.trim()}`, 10)
  const m = r.find((x) => x.postcode === cp.trim() && x.city)
  return m ? { municipio: m.city!, provincia: m.province || "" } : null
}

// ---------- Coordenadas de una dirección completa (rutas y distancias) ----------
let ultimaNominatim = 0
async function nominatim(q: string): Promise<{ lat: number; lon: number } | null> {
  // Política de uso de Nominatim: máximo 1 petición por segundo
  const espera = ultimaNominatim + 1100 - Date.now()
  ultimaNominatim = Date.now() + Math.max(espera, 0)
  if (espera > 0) await new Promise((r) => setTimeout(r, espera))
  const j = await getJSON(`${NOMINATIM}?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(q)}`, 8000)
  const p = j?.[0] ? { lat: num(j[0].lat), lon: num(j[0].lon) } : null
  return p && p.lat !== undefined && p.lon !== undefined ? { lat: p.lat, lon: p.lon } : null
}

export async function geocodificar(q: string): Promise<{ lat: number; lon: number } | null> {
  const texto = q.trim()
  if (!texto || /^direcci[oó]n no especificada$/i.test(texto) || texto === "N/D") return null
  const k = norm(texto)
  const hit = cachePunto.get(k)
  if (hit !== undefined) return hit

  let p: { lat: number; lon: number } | null = null

  const c = await getJSON(`${CARTO}/find?q=${encodeURIComponent(texto)}&countrycodes=es`)
  const rc = parseCartoCiudad(Array.isArray(c) ? c[0] : c)
  if (rc?.lat !== undefined && rc?.lon !== undefined) p = { lat: rc.lat, lon: rc.lon }

  if (!p) {
    const ph = await getJSON(`${PHOTON}?q=${encodeURIComponent(texto)}&limit=1&lat=${SESGO.lat}&lon=${SESGO.lon}`)
    const rp = parsePhoton(ph?.features?.[0])
    if (rp?.lat !== undefined && rp?.lon !== undefined) p = { lat: rp.lat, lon: rp.lon }
  }

  if (!p) p = await nominatim(texto)

  // Solo se guardan aciertos largo tiempo; los fallos se reintentan pronto
  if (p) cachePunto.set(k, p)
  return p
}

/** Filtros del listado de licitaciones: comunidad autónoma, provincia y anuncios repetidos. Sin red ni base de datos. */
import type { Licitacion } from "@/lib/licitaciones"

const COMUNIDADES: Record<string, string[]> = {
  Andalucía: ["Almería", "Cádiz", "Córdoba", "Granada", "Huelva", "Jaén", "Málaga", "Sevilla"],
  Aragón: ["Huesca", "Teruel", "Zaragoza"],
  Asturias: ["Asturias"],
  Canarias: ["Las Palmas", "Santa Cruz de Tenerife"],
  Cantabria: ["Cantabria"],
  "Castilla-La Mancha": ["Albacete", "Ciudad Real", "Cuenca", "Guadalajara", "Toledo"],
  "Castilla y León": ["Ávila", "Burgos", "León", "Palencia", "Salamanca", "Segovia", "Soria", "Valladolid", "Zamora"],
  Cataluña: ["Barcelona", "Girona", "Lleida", "Tarragona"],
  Ceuta: ["Ceuta"],
  "Comunidad de Madrid": ["Madrid"],
  "Comunitat Valenciana": ["Alicante", "Castellón", "Valencia"],
  Extremadura: ["Badajoz", "Cáceres"],
  Galicia: ["A Coruña", "Lugo", "Ourense", "Pontevedra"],
  "Illes Balears": ["Illes Balears"],
  "La Rioja": ["La Rioja"],
  Melilla: ["Melilla"],
  "Región de Murcia": ["Murcia"],
  Navarra: ["Navarra"],
  "País Vasco": ["Álava", "Bizkaia", "Gipuzkoa"],
}
/** Otros nombres con los que las plataformas escriben el mismo sitio. */
const ALIAS: Record<string, string[]> = {
  Alicante: ["Alacant"], Castellón: ["Castelló"], Valencia: ["València"], Girona: ["Gerona"], Lleida: ["Lérida"],
  "A Coruña": ["Coruña", "La Coruña"], Ourense: ["Orense"], Álava: ["Araba"], Bizkaia: ["Vizcaya"], Gipuzkoa: ["Guipúzcoa"],
  "Illes Balears": ["Baleares", "Islas Baleares", "Mallorca", "Menorca", "Ibiza", "Eivissa", "Formentera", "Eivissa y Formentera"],
  "Las Palmas": ["Palmas, Las", "Gran Canaria", "Lanzarote", "Fuerteventura"],
  "Santa Cruz de Tenerife": ["Tenerife", "La Palma", "La Gomera", "El Hierro"],
  Asturias: ["Principado de Asturias"], Navarra: ["Nafarroa", "Comunidad Foral de Navarra"], "La Rioja": ["Rioja, La"],
  "Comunitat Valenciana": ["Comunidad Valenciana"], Cataluña: ["Catalunya"], "País Vasco": ["Euskadi"], "Región de Murcia": [],
}

const llano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

type Lugar = { comunidad: string; provincia: string }
const LUGARES = new Map<string, Lugar>()
const anotar = (nombre: string, l: Lugar) => {
  for (const n of [nombre, ...(ALIAS[nombre] || [])]) if (!LUGARES.has(llano(n))) LUGARES.set(llano(n), l)
}
// Primero las provincias: «Madrid» o «Asturias» son las dos cosas
for (const [comunidad, provincias] of Object.entries(COMUNIDADES)) for (const provincia of provincias) anotar(provincia, { comunidad, provincia })
for (const [comunidad, provincias] of Object.entries(COMUNIDADES)) anotar(comunidad, { comunidad, provincia: provincias.length === 1 ? provincias[0] : "" })

/** Lugares de un texto como «Araba/Álava» o «Sevilla, Huelva y Jaén». Vacío si no se reconoce (por ejemplo, «España»). */
export function lugares(texto: string): Lugar[] {
  const entero = LUGARES.get(llano(texto))
  const r = entero ? [entero] : texto.split(/[/,;()·]| y | e | - /).flatMap((t) => LUGARES.get(llano(t)) ?? [])
  return [...new Map(r.map((l) => [`${l.comunidad}|${l.provincia}`, l])).values()]
}

/** ¿La oficial `o` es el mismo anuncio que `a`, encontrado por el agente en otra web? */
export function mismoAnuncio(a: Licitacion, o: Licitacion): boolean {
  const [x, y] = [llano(a.organismo), llano(o.organismo)]
  const organismo = !!x && !!y && (x.includes(y) || y.includes(x))
  const plazo = !!a.fin_plazo && a.fin_plazo === o.fin_plazo
  const importe = a.importe !== null && a.importe === o.importe
  const expediente = !!a.expediente && llano(a.expediente) === llano(o.expediente)
  return (organismo && (expediente || importe || (plazo && a.importe === null))) || (plazo && importe)
}

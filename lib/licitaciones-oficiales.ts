/** Lectura de los datos abiertos de la Plataforma de Contratación y filtro de lo que interesa. Sin red ni base de datos. */
import { EPIGRAFES, type Epigrafe, type Licitacion } from "@/lib/licitaciones"

const BASE = "https://contrataciondelsectorpublico.gob.es/sindicacion/"
export const FUENTES = [
  { id: "placsp", nombre: "Plataforma del Estado", url: `${BASE}sindicacion_643/licitacionesPerfilesContratanteCompleto3.atom` },
  { id: "autonomicas", nombre: "Plataformas autonómicas", url: `${BASE}sindicacion_1044/PlataformasAgregadasSinMenores.atom` },
] as const

/** Solo se siguen enlaces a los propios ficheros oficiales. */
export function urlOficial(url: string): boolean {
  try {
    const u = new URL(url)
    return (
      u.protocol === "https:" &&
      ["contrataciondelsectorpublico.gob.es", "contrataciondelestado.es"].includes(u.hostname) &&
      u.pathname.startsWith("/sindicacion/")
    )
  } catch {
    return false
  }
}

/* ---------- XML ---------- */

const texto = (s = "") =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()

/** Contenido de cada etiqueta con ese nombre (sin prefijo), en orden. No sirve para etiquetas anidadas en sí mismas. */
const bloques = (xml: string, etiqueta: string) =>
  [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${etiqueta}(?:\\s[^>]*[^/>])?>([\\s\\S]*?)</(?:[\\w-]+:)?${etiqueta}>`, "g"))].map((m) => m[1])
const bloque = (xml: string, etiqueta: string) => bloques(xml, etiqueta)[0] ?? ""
const valor = (xml: string, etiqueta: string) => texto(bloque(xml, etiqueta))

export interface Anuncio {
  id: string
  organismo: string
  objeto: string
  lotes: string[]
  expediente: string
  /** Código oficial: PRE anuncio previo, PUB en plazo, EV en evaluación, ADJ, RES, ANUL */
  situacion: string
  /** 1 suministros, 2 servicios, 3 obras… */
  tipo: string
  cpv: string[]
  importe: number | null
  provincia: string
  duracion: string
  fin_plazo: string
  hora_fin: string
  fuente: string
  /** Fecha y hora ISO del último cambio */
  actualizado: string
}

const UNIDADES: Record<string, [string, string]> = { ANN: ["año", "años"], MON: ["mes", "meses"], DAY: ["día", "días"] }

function leerEntrada(xml: string, fuente: string): Anuncio | null {
  const num = valor(xml, "id").match(/(\d+)$/)?.[1]
  const actualizado = Date.parse(valor(xml, "updated"))
  if (!num || Number.isNaN(actualizado)) return null
  const proyecto = bloque(xml, "ProcurementProject")
  const lotes = bloques(xml, "ProcurementProjectLot")
  const plazo = bloque(xml, "TenderSubmissionDeadlinePeriod")
  const importe = Number.parseFloat(valor(bloque(proyecto, "BudgetAmount"), "TaxExclusiveAmount"))
  const d = proyecto.match(/<cbc:DurationMeasure[^>]*unitCode="(\w+)"[^>]*>\s*(\d+)/)
  const unidad = d && UNIDADES[d[1]]
  return {
    id: `${fuente}-${num}`,
    organismo: valor(bloque(bloque(xml, "LocatedContractingParty"), "PartyName"), "Name"),
    objeto: valor(proyecto, "Name") || valor(xml, "title"),
    lotes: lotes.map((l) => valor(bloque(l, "ProcurementProject"), "Name")).filter(Boolean),
    expediente: valor(xml, "ContractFolderID"),
    situacion: valor(xml, "ContractFolderStatusCode"),
    tipo: valor(proyecto, "TypeCode"),
    cpv: [...new Set([proyecto, ...lotes].flatMap((b) => bloques(b, "ItemClassificationCode").map(texto)))],
    importe: Number.isFinite(importe) && importe > 0 ? importe : null,
    provincia: valor(bloque(proyecto, "RealizedLocation"), "CountrySubentity"),
    duracion: unidad ? `${d[2]} ${unidad[d[2] === "1" ? 0 : 1]}` : "",
    fin_plazo: valor(plazo, "EndDate").slice(0, 10),
    hora_fin: valor(plazo, "EndTime").slice(0, 5),
    fuente: texto(xml.match(/<link\b[^>]*\bhref="([^"]+)"/)?.[1]).replace(/^http:/, "https:"),
    actualizado: new Date(actualizado).toISOString(),
  }
}

export interface Pagina {
  anuncios: Anuncio[]
  /** Fecha del cambio más antiguo y del más reciente de la página */
  desde: string
  hasta: string
  siguiente: string
  /** Anuncios retirados por la Plataforma: id y momento */
  retirados: { id: string; cuando: string }[]
}

export function leerPagina(xml: string, fuente: string): Pagina {
  if (!/<(?:\w+:)?feed[\s>]/.test(xml.slice(0, 5000))) throw new Error("La respuesta no es el fichero de licitaciones")
  const entradas = bloques(xml, "entry")
  const anuncios = entradas.map((e) => leerEntrada(e, fuente)).filter((a): a is Anuncio => !!a)
  if (entradas.length && !anuncios.length) throw new Error("Ha cambiado el formato del fichero de licitaciones")
  const cabecera = xml.slice(0, xml.indexOf("<entry") >>> 0)
  const enlace = [...cabecera.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).find((l) => /rel="next"/.test(l))
  const fechas = anuncios.map((a) => a.actualizado).sort()
  return {
    anuncios,
    desde: fechas[0] ?? "",
    hasta: fechas.at(-1) ?? "",
    siguiente: texto(enlace?.match(/href="([^"]+)"/)?.[1]),
    retirados: [...cabecera.matchAll(/<at:deleted-entry\b[^>]*>/g)].flatMap(([t]) => {
      const n = t.match(/ref="[^"]*?(\d+)"/)?.[1]
      const cuando = Date.parse(t.match(/when="([^"]+)"/)?.[1] ?? "")
      return n && !Number.isNaN(cuando) ? [{ id: `${fuente}-${n}`, cuando: new Date(cuando).toISOString() }] : []
    }),
  }
}

/* ---------- Qué interesa ---------- */

const llano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")

// Castellano, catalán/valenciano, gallego y euskera; sobre texto sin tildes ni signos.
const ALQUILER = /\b(alquiler|alquileres|arrendamientos?|renting|lloguer|arrendament|aluguer|alugamento|alokairu\w*|errentamendu\w*)\b/
const PORTATIL = "(portatil(es|s)?|quimic[oa]s?|quimics?|prefabricad[oa]s?|prefabricats?|modular(es|s)?|transportables?|autonom[oa]s?)"
const [SANITARIOS, CAMERINOS, CASETAS, VALLAS, CONTENEDORES, CARPAS, ESCENARIOS, EVENTOS] = EPIGRAFES
const MATERIAL: [Epigrafe, RegExp][] = [
  [SANITARIOS, new RegExp(`\\b(aseos?|wcs?|w c|sanitarios?|sanitaris?|banos?|banys?|inodoros?|urinarios?|cabinas?|cabines|lavabos?|duchas?|dutxes)\\b.{0,40}\\b${PORTATIL}\\b`)],
  [SANITARIOS, /\b(aseos?|wcs?|banos?|inodoros?|urinarios?|duchas?) moviles\b|\bcabinas? (sanitarias?|wc|de (aseo|bano|wc|ducha))|\bkomun\w* (kimiko|eramangarri)\w*/],
  [SANITARIOS, /\bmodulos? sanitarios? (wcs?|w c|portatil\w*|quimic\w*|autonom\w*)\b/],
  [CAMERINOS, /\b(camerinos?|camerins|camerinos)\b/],
  [CASETAS, /\b(casetas?|casetes|casetak)\b/],
  [CASETAS, /\b(modul(o|os|s)?|construccion(es)?|construccions|edificios?|edificis?|aulas?|aules|oficinas?|vestuarios?|vestidors|vestiarios?|barracones|barracons|instalaciones)\b.{0,40}\b(prefabricad\w*|prefabricat\w*|modular(es|s)?)\b/],
  [CASETAS, /\bprefabricad\w*\b.{0,25}\b(aseos?|vestuarios?|oficinas?|aulas?)\b|\bmodulos? (de )?(aseos?|vestuarios?|oficinas?|obra)\b/],
  [VALLAS, /\b(vallas?|vallados?|valados?|hesiak?|hesi)\b|\btanques? (mobils?|metal\w+|d obra|de seguretat|antiaval\w+)\b/],
  [CARPAS, /\b(carpas?|carpes|karpa|karpak|jaimas?)\b/],
  [ESCENARIOS, /\b(escenarios?|escenaris?|eszenatoki\w*|oholtza\w*|tarimas?|tarimes|entarimad\w*|gradas?|grades|graderios?|graderies|harmaila\w*|bancadas)\b/],
]
const CONTENEDOR = /\b(contenedor|contenedores|contenidors?|colectores maritimos|edukiontzi\w*)\b/
const RESIDUOS =
  /\b(residuos?|residus|basuras?|recicla\w*|reciclatge|rsu|recogida|recollida|soterrad\w*|vidrio|envases?|papel|carton|organic[oa]s?|higienic\w*|escombros?|punto limpio|deixalleria|lixo|hondakin\w*|carga (lateral|trasera)|cartuchos|kubernetes|docker|software|isotermic\w*|criogenic\w*)\b/
const EVENTO =
  /\b(infraestructuras?|infraestructures|montajes?|muntatges?|montaxes?|equipamientos?|estructuras|estructures|alquiler|lloguer|aluguer)\b.{0,100}\b(eventos?|esdeveniments|fiestas?|festes|festas|festejos|ferias?|fires|feiras?|romerias?|verbenas?|carnaval(es)?|conciertos?|jaiak)\b/
const SOLO_ESPECTACULO = /\b(sonido|iluminacion|alumbrado|audiovisual\w*|pirotec\w*|fuegos artificiales|orquestas?|luces|enllumenat|sonoritzacio|stands?|carrozas?|atracciones|hinchables)\b/
const NUNCA =
  /\b(publicitari\w*|nichos?|columbarios?|redaccion (de|del) (los )?proyectos?|direccion (de|facultativa|de las) ?(obras?)?|coordinacion de seguridad|parquet|escenarios? (climatic\w*|energetic\w*|de (futuro|simulacion|emision\w*|cambio))|simulacion clinica)\b/
/** Edificios prefabricados, vallas y carpas: bastan aunque el título no lo diga. */
const CPV: [Epigrafe, RegExp][] = [
  [CASETAS, /^44211/],
  [VALLAS, /^(349282|34928310)/],
  [CARPAS, /^39522530/],
]
const TIPOS_FUERA = ["21", "22", "31", "32", "50"] // concesiones y patrimoniales

/** Tipos de material del anuncio, por su título, sus lotes y sus códigos CPV. Vacío si no se reconoce ninguno. */
export function epigrafes(a: Pick<Anuncio, "objeto" | "lotes" | "cpv">): Epigrafe[] {
  const frases = [a.objeto, ...a.lotes].map(llano)
  const r = new Set<Epigrafe>()
  for (const f of frases) {
    if (NUNCA.test(f)) continue
    for (const [e, re] of MATERIAL) if (re.test(f)) r.add(e)
    if (CONTENEDOR.test(f) && !RESIDUOS.test(f) && !RESIDUOS.test(frases[0])) r.add(CONTENEDORES)
    if (EVENTO.test(f) && (/infraestructur/.test(f) || !SOLO_ESPECTACULO.test(f))) r.add(EVENTOS)
  }
  for (const [e, re] of CPV) if (a.cpv.some((c) => re.test(c))) r.add(e)
  return EPIGRAFES.filter((e) => r.has(e))
}

export type Modalidad = "alquiler" | "servicio" | "compra"

/** null si no interesa. */
export function modalidad(a: Pick<Anuncio, "objeto" | "lotes" | "tipo" | "cpv">): Modalidad | null {
  if (TIPOS_FUERA.includes(a.tipo)) return null
  const frases = [a.objeto, ...a.lotes].map(llano)
  const alquiler = frases.some((f) => ALQUILER.test(f))
  if (a.tipo === "3" && !alquiler) return null
  if (NUNCA.test(frases[0])) return null
  if (!epigrafes(a).length) return null
  return alquiler ? "alquiler" : a.tipo === "1" ? "compra" : "servicio"
}

export const ABIERTA = ["PRE", "PUB"]

/** Lo que manda la Plataforma pisa plazo, importe y situación; lo leído de los pliegos y la fecha de alta se conservan. */
export function aLicitacion(a: Anuncio, m: Modalidad, previa: Licitacion | null, hoy: string): Partial<Licitacion> {
  return {
    objeto: a.objeto,
    organismo: a.organismo,
    provincia: a.provincia,
    expediente: a.expediente,
    duracion: a.duracion,
    alta: hoy,
    ...previa,
    id: a.id,
    importe: a.importe ?? previa?.importe ?? null,
    fin_plazo: a.fin_plazo || previa?.fin_plazo || "",
    hora_fin: a.fin_plazo ? a.hora_fin : previa?.hora_fin || "",
    fuente: a.fuente || previa?.fuente || "",
    situacion: a.situacion,
    modalidad: m,
    epigrafes: epigrafes(a),
    sin_confirmar: undefined,
    actualizado: a.actualizado,
  }
}

/** «Presentarse»: qué huecos quedan en los documentos, qué se pregunta y cómo se rellenan. Sin red ni base de datos. */
import { CAMPOS_EMPRESA, MARCAS } from "@/lib/licitaciones"

export interface Pregunta {
  clave: string
  pregunta: string
  ayuda?: string
  opciones?: string[]
}
export type Respuestas = Record<string, string>
export interface Documento {
  id: string
  titulo: string
  texto: string
  /** Modelo propio del pliego: cada hueco se pregunta por separado, con su frase */
  anexo?: boolean
}

/** Preguntas de los modelos de la app que dependen de cada licitación. La clave es el texto del hueco. */
export const PREGUNTAS_OFERTA: Record<string, Omit<Pregunta, "clave">> = {
  importe: { pregunta: "¿Qué precio ofreces, sin IVA? (€)", ayuda: "Por ejemplo: 9.100,50. El IVA y el total los calcula la app." },
  tipo: { pregunta: "¿Qué IVA se aplica? (%)", opciones: ["21", "10", "4", "0"] },
  "mejoras ofertadas o «ninguna»": { pregunta: "¿Qué mejoras ofreces?", ayuda: "Si no ofreces ninguna, escribe «ninguna»." },
  "pertenece / no pertenece": { pregunta: "¿La empresa pertenece a un grupo empresarial?", opciones: ["pertenece", "no pertenece"] },
  "concurre / no concurre": { pregunta: "¿Se presenta también otra empresa de vuestro grupo?", opciones: ["concurre", "no concurre"] },
}

const HUECO = /\[COMPLETAR(?::\s*([^\]]*))?\]/g
const EMPRESA = new Set<string>(CAMPOS_EMPRESA.map(([k]) => k))
const MARCA_DE = new Map(Object.entries(MARCAS).map(([k, v]) => [v, k]))

/** Euros escritos a la española: «9.100,50», «9100,5» o «9100.50». null si no se entiende. */
export function leerImporte(s: string): number | null {
  let t = s.replace(/[\s€]/g, "")
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(t) || /^\d+,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".")
  return /^\d+(\.\d{1,2})?$/.test(t) && Number(t) > 0 ? Number(t) : null
}
const euros = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" } as Intl.NumberFormatOptions)

/** Lo que se deduce de otras respuestas y por tanto no se pregunta. */
export function deducir(r: Respuestas): Respuestas {
  const d: Respuestas = { ...r, "o:cuota": "", "o:total": "" }
  const importe = leerImporte(r["o:importe"] || "")
  d["o:importe"] = importe === null ? "" : euros(importe)
  if (importe !== null && r["o:tipo"]) {
    const cent = Math.round(importe * 100)
    const cuota = Math.round((cent * Number(r["o:tipo"])) / 100)
    d["o:cuota"] = euros(cuota / 100)
    d["o:total"] = euros((cent + cuota) / 100)
  }
  // Sin grupo no puede haber otra empresa del grupo
  if (r["o:pertenece / no pertenece"] === "no pertenece") d["o:concurre / no concurre"] = "no concurre"
  return d
}

function recorrer(doc: Documento, f: (clave: string, etiqueta: string, posicion: number, hueco: string) => string): string {
  let n = 0
  return doc.texto.replace(HUECO, (hueco, e: string | undefined, pos: number) => {
    const etiqueta = (e || "").trim()
    n++
    const marca = MARCA_DE.get(etiqueta)
    const clave = marca ? `${EMPRESA.has(marca) ? "e" : "l"}:${marca}` : doc.anexo ? `${doc.id}:${n}` : `o:${etiqueta}`
    return f(clave, etiqueta, pos, hueco)
  })
}

/** Preguntas necesarias para completar los documentos, sin repetir ninguna. */
export function preguntas(docs: Documento[], r: Respuestas): Pregunta[] {
  const p = new Map<string, Pregunta>()
  const sabidas = deducir(r)
  for (const d of docs)
    recorrer(d, (clave, etiqueta, pos, hueco) => {
      const deducida = ["o:cuota", "o:total"].includes(clave) || (clave === "o:concurre / no concurre" && sabidas[clave] === "no concurre" && !r[clave])
      if (!p.has(clave) && !deducida) {
        const linea = d.texto.slice(d.texto.lastIndexOf("\n", pos) + 1).split("\n")[0].replace(HUECO, "____").trim()
        const propia = d.anexo ? undefined : PREGUNTAS_OFERTA[etiqueta]
        p.set(clave, {
          clave,
          pregunta: propia?.pregunta || (etiqueta ? etiqueta[0].toUpperCase() + etiqueta.slice(1) : "Dato que falta"),
          ayuda: propia ? propia.ayuda : clave.startsWith("e:") ? undefined : `En «${d.titulo}»: ${linea.slice(0, 220)}`,
          opciones: propia?.opciones || (clave === "e:pyme" ? ["sí", "no"] : undefined),
        })
      }
      return hueco
    })
  return [...p.values()]
}

/** Casillas de un modelo del pliego, para que las marque la persona. */
export function casillas(d: Documento): { clave: string; texto: string }[] {
  return [...d.texto.matchAll(/☐[ \t]*([^☐\n]*)/g)].map((m, i) => ({ clave: `${d.id}!${i}`, texto: m[1].trim() || "Casilla sin texto" }))
}

/** El documento con las respuestas puestas. Lo que no se ha contestado sigue marcado como hueco. */
export function completar(d: Documento, r: Respuestas): string {
  const valores = deducir(r)
  const texto = recorrer(d, (clave, _e, _p, hueco) => valores[clave]?.trim() || hueco)
  let i = 0
  return texto.replace(/☐/g, () => (r[`${d.id}!${i++}`] ? "☒" : "☐"))
}

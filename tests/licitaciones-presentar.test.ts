import { describe, expect, it } from "vitest"
import { aWord, CAMPOS_EMPRESA, normalizarLicitacion, pendientes, PLANTILLAS, rellenar } from "@/lib/licitaciones"
import { casillas, completar, leerImporte, preguntas, type Documento } from "@/lib/licitaciones-presentar"

const lic = normalizarLicitacion({ id: "x", objeto: "Alquiler de aseos", organismo: "Ayuntamiento", respuestas: { "o:importe": "9", "e:iban": "no", "o:x": {} } })
const docs = (empresa: any): Documento[] => PLANTILLAS.map((p) => ({ id: p.id, titulo: p.nombre, texto: rellenar(p.texto, empresa, lic) }))

it.each([["9.100,50", 9100.5], ["9100,5", 9100.5], ["9100.50", 9100.5], ["9.100", 9100], ["1.234.567 €", 1234567], ["nueve", null], ["0", null], ["9,100.50", null]])(
  "leerImporte %s",
  (s, n) => expect(leerImporte(s as string)).toBe(n),
)

describe("presentarse", () => {
  it("pregunta solo lo que falta y, al contestar todo, no queda ningún hueco", () => {
    const vacio = docs({})
    const claves = preguntas(vacio, {}).map((p) => p.clave)
    expect(new Set(claves).size).toBe(claves.length)
    for (const [k] of CAMPOS_EMPRESA) expect(claves).toContain(`e:${k}`)
    expect(claves).toContain("l:expediente")
    expect(claves).not.toContain("o:total")
    const r = Object.fromEntries(claves.map((c) => [c, "dato"]))
    Object.assign(r, { "o:importe": "1.000,05", "o:tipo": "21" })
    const hechos = vacio.map((d) => completar(d, r))
    expect(hechos.map(pendientes)).toEqual([0, 0, 0])
    expect(hechos[2]).toContain("IVA (21 %): 210,01 euros")
    expect(hechos[2]).toContain("Importe total: 1.210,06 euros")
  })
  it("no vuelve a preguntar lo que ya está en los datos de la empresa", () => {
    expect(preguntas(docs({ nif: "B1" }), {}).map((p) => p.clave)).not.toContain("e:nif")
  })
  it("sin grupo empresarial no pregunta por otras empresas del grupo", () => {
    const r = { "o:pertenece / no pertenece": "no pertenece" }
    expect(preguntas(docs({}), r).map((p) => p.clave)).not.toContain("o:concurre / no concurre")
    expect(completar(docs({})[1], r)).toContain("no pertenece a un grupo empresarial y no concurre")
  })
  it("un importe que no se entiende sigue siendo un hueco", () => {
    expect(pendientes(completar(docs({})[2], { "o:importe": "mucho", "o:tipo": "21" }))).toBeGreaterThan(2)
  })
  it("en un modelo del pliego pregunta cada hueco por separado y marca solo las casillas elegidas", () => {
    const d: Documento = { id: "a", titulo: "Anexo I", anexo: true, texto: "Lote 1: [COMPLETAR: precio] €\nLote 2: [COMPLETAR: precio] €\n☐ Sí ☐ No\n[COMPLETAR: NIF de la sociedad]" }
    expect(preguntas([d], {}).map((p) => p.clave)).toEqual(["a:1", "a:2", "e:nif"])
    expect(casillas(d).map((c) => c.texto)).toEqual(["Sí", "No"])
    expect(completar(d, { "a:1": "5", "a:2": "$& 7", "a!1": "x" })).toBe("Lote 1: 5 €\nLote 2: $& 7 €\n☐ Sí ☒ No\n[COMPLETAR: NIF de la sociedad]")
  })
  it("con la licitación solo se guardan respuestas de la oferta, nunca datos de la empresa", () => {
    expect(lic.respuestas).toEqual({ "o:importe": "9" })
  })
  it("el Word separa los documentos en páginas", () => {
    expect(aWord("a", "b").match(/page-break-before/g)).toHaveLength(1)
  })
})

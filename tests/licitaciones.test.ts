import { describe, expect, it } from "vitest"
import agente from "@/data/licitaciones/licitaciones.json"
import { aWord, crearId, fusionar, normalizarEmpresa, normalizarLicitacion, pendientes, PLANTILLAS, rellenar } from "@/lib/licitaciones"

const lic = normalizarLicitacion({
  id: "x",
  objeto: "Alquiler de aseos",
  organismo: "Ayuntamiento",
  expediente: "12/2027",
  importe: 9100.5,
  fin_plazo: "2027-01-15",
  resumen: { mejoras: ["Una limpieza más al día: 10 puntos (pág. 4)"] },
})

describe("normalizarLicitacion", () => {
  it("descarta fechas, importes y enlaces no válidos en vez de inventarlos", () => {
    const l = normalizarLicitacion({ fin_plazo: "en 15 días", importe: "9.100", fuente: "javascript:alert(1)", resumen: { mejoras: "no" } })
    expect([l.fin_plazo, l.importe, l.fuente, l.resumen.mejoras]).toEqual(["", null, "", []])
    expect(normalizarLicitacion(null).resumen.penalizaciones).toEqual([])
  })
  it("el fichero del agente cumple el formato y no repite id", () => {
    const l = (agente as any[]).map(normalizarLicitacion)
    expect(l).toEqual(agente)
    expect(new Set(l.map((x) => x.id)).size).toBe(l.length)
    expect(l.every((x) => x.id && x.objeto)).toBe(true)
  })
})

it("fusionar completa huecos sin pisar lo que había", () => {
  const otra = normalizarLicitacion({
    objeto: "Otro",
    provincia: "Madrid",
    resumen: { mejoras: ["Una limpieza más al día: 10 puntos (pág. 4)"], penalizaciones: ["200 € por hora de retraso (pág. 9)"] },
  })
  const f = fusionar(lic, otra)
  expect([f.id, f.objeto, f.provincia, f.importe]).toEqual(["x", "Alquiler de aseos", "Madrid", 9100.5])
  expect(f.resumen.mejoras).toHaveLength(1)
  expect(f.resumen.penalizaciones).toHaveLength(1)
})

it("crearId es estable y sin tildes", () => {
  expect(crearId({ organismo: "Ayto. de Móstoles", expediente: "C/12-2027", objeto: "" })).toBe("ayto-de-mostoles-c-12-2027")
})

describe("documentos", () => {
  it("pone los datos y marca lo que falta", () => {
    const t = rellenar("{{razon_social}} / {{nif}} / {{ expediente }} / {{rara}}", normalizarEmpresa({ razon_social: "Empresa $& SL", nif: " " }), lic)
    expect(t).toBe("Empresa $& SL / [COMPLETAR: NIF de la sociedad] / 12/2027 / [COMPLETAR: rara]")
    expect(pendientes(t)).toBe(2)
  })
  it("ninguna plantilla deja marcas sin tratar", () => {
    for (const p of PLANTILLAS) expect(rellenar(p.texto, {}, lic)).not.toMatch(/\{\{/)
  })
  it("el Word no ejecuta lo que venga en el texto", () => {
    expect(aWord("<script>x</script> [COMPLETAR: a]")).toContain("&lt;script&gt;x&lt;/script&gt; <span")
  })
})

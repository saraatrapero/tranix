import { describe, expect, it } from "vitest"
import { normalizarLicitacion } from "@/lib/licitaciones"
import { lugares, mismoAnuncio } from "@/lib/licitaciones-filtros"
import { epigrafes } from "@/lib/licitaciones-oficiales"

describe("lugares", () => {
  it.each([
    ["Barcelona", "Cataluña", "Barcelona"],
    ["València", "Comunitat Valenciana", "Valencia"],
    ["Valencia/València", "Comunitat Valenciana", "Valencia"],
    ["Araba/Álava", "País Vasco", "Álava"],
    ["Palmas, Las", "Canarias", "Las Palmas"],
    ["Comunidad de Madrid", "Comunidad de Madrid", "Madrid"],
    ["Castilla y León", "Castilla y León", ""],
  ])("%s", (t, comunidad, provincia) => expect(lugares(t)).toEqual([{ comunidad, provincia }]))
  it("admite varias provincias y no inventa si no reconoce el sitio", () => {
    expect(lugares("Sevilla, Huelva, Jaén").map((l) => l.provincia)).toEqual(["Sevilla", "Huelva", "Jaén"])
    expect([lugares("España"), lugares("")]).toEqual([[], []])
  })
})

it("epígrafes por título, lote y CPV", () => {
  const e = (objeto: string, lotes: string[] = [], cpv: string[] = []) => epigrafes({ objeto, lotes, cpv })
  expect(e("Alquiler de carpas y vallas")).toEqual(["Vallas y vallado", "Carpas"])
  expect(e("Material para festejos", ["Alquiler de escenarios"])).toEqual(["Escenarios, tarimas y gradas"])
  expect(e("Suministro de módulos sanitarios W.C. para las fiestas", [], ["44211100"])).toEqual(["Sanitarios y aseos portátiles", "Casetas y módulos"])
  expect(e("Contenedores para recogida de residuos")).toEqual([])
})

it("reconoce el mismo anuncio aunque el organismo se escriba distinto", () => {
  const l = (o: any) => normalizarLicitacion({ id: "x", objeto: "x", ...o })
  const a = l({ organismo: "Ayuntamiento de Riosa", fin_plazo: "2026-12-30" })
  expect(mismoAnuncio(a, l({ organismo: "Alcaldía del Ayuntamiento de Riosa", fin_plazo: "2026-12-30", importe: 5 }))).toBe(true)
  expect(mismoAnuncio(a, l({ organismo: "Ayuntamiento de Gijón", fin_plazo: "2026-12-30", importe: 5 }))).toBe(false)
  expect(mismoAnuncio(l({ organismo: "A", importe: 9, fin_plazo: "2026-12-30" }), l({ organismo: "B", importe: 9, fin_plazo: "2026-12-30" }))).toBe(true)
  expect(mismoAnuncio(l({}), l({}))).toBe(false)
})

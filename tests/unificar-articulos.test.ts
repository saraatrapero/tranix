import { describe, expect, it } from "vitest"
import { codigosConflictivos, nombreSinNumero, numeroFinal, proponerUnidades } from "@/lib/unificar-articulos"

describe("unificar artículos", () => {
  it("saca el número del final del nombre", () => {
    expect(["Sanitario recirculación 31 01", "Aseo 31-02 ", "WC31", "Aseo 2 plazas"].map(numeroFinal)).toEqual(["31 01", "31-02", "31", ""])
    expect(nombreSinNumero("Sanitario recirculación - 31 01")).toBe("Sanitario recirculación")
  })
  const a = { id: "a", codigo: "31 01", nombre: "Aseo 31 01", stock: 1, unidades: [] }
  const b = { id: "b", codigo: "ART-1", nombre: "Aseo 31 02", stock: 1, unidades: [{ id: "u", codigo: "ASEO-1", estado: "alquilado" }] }
  it("una fila por unidad, conservando su referencia o usando la del nombre", () => {
    expect(proponerUnidades([a, b], "referencia").map((u) => [u.entidad_id, u.codigo])).toEqual([[null, "31 01"], ["u", "ASEO-1"]])
    expect(proponerUnidades([a, b], "nombre").map((u) => u.codigo)).toEqual(["31 01", "31 02"])
  })
  it("numera las que faltan y no cuenta las vendidas", () => {
    const c = { id: "c", codigo: "V", nombre: "Valla", stock: 2, unidades: [{ id: "x", codigo: "V-1", estado: "vendido" }] }
    expect(proponerUnidades([c], "referencia").map((u) => u.codigo)).toEqual(["V-1", "V-2", "V-3"])
  })
  it("señala números vacíos o repetidos", () => {
    const u = (codigo: string) => ({ articulo_id: "a", entidad_id: null, origen: "", codigo })
    expect([...codigosConflictivos([u("1"), u("1 "), u("2"), u(" ")])]).toEqual(["1", ""])
  })
})

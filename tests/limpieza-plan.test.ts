import { describe, expect, it } from "vitest"
import { generarFechasLimpieza } from "@/lib/limpieza-plan"

describe("generarFechasLimpieza", () => {
  it("diaria incluye inicio y fin", () => {
    expect(generarFechasLimpieza("diaria", "2027-01-30", "2027-02-02")).toEqual(["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02"])
  })
  it("semanal desde la primera fecha indicada", () => {
    expect(generarFechasLimpieza("semanal", "2027-01-01", "2027-01-31", "2027-01-05")).toEqual(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"])
  })
  it("mensual respeta el fin de mes", () => {
    expect(generarFechasLimpieza("mensual", "2027-01-31", "2027-04-30")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"])
  })
  it("fechas concretas sin duplicados y ordenadas; sin definir vacío", () => {
    expect(generarFechasLimpieza("fecha", "", "", undefined, ["2027-03-02", "2027-03-01", "2027-03-02", "malo"])).toEqual(["2027-03-01", "2027-03-02"])
    expect(generarFechasLimpieza("sin_definir", "2027-01-01", "2027-02-01")).toEqual([])
  })
  it("rango al revés no genera nada", () => {
    expect(generarFechasLimpieza("diaria", "2027-02-01", "2027-01-01")).toEqual([])
  })
})

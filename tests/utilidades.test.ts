import { describe, expect, it } from "vitest"
import { parseCSV } from "@/lib/csv"
import { agruparPorFamilia, claveFamilia, SIN_FAMILIA } from "@/lib/familias"
import { hhmm, parseVentana } from "@/lib/ruta-optima"

describe("parseCSV", () => {
  it("detecta ; o , y respeta comillas y saltos de línea", () => {
    expect(parseCSV('a;b\n"1;x";"dijo ""hola"""\n')).toEqual([
      ["a", "b"],
      ["1;x", 'dijo "hola"'],
    ])
    expect(parseCSV('a,b\r\n"línea\nsegunda",2')).toEqual([
      ["a", "b"],
      ["línea\nsegunda", "2"],
    ])
  })
})

describe("familias", () => {
  it("clave sin tildes ni mayúsculas", () => {
    expect(claveFamilia("  Casetas  Oficina ")).toBe(claveFamilia("casetas oficina"))
    expect(claveFamilia("Aseos")).toBe(claveFamilia("ASEOS"))
    expect(claveFamilia("Iluminación")).toBe(claveFamilia("iluminacion"))
  })
  it("agrupa, ordena con orden natural y deja «Sin familia» al final", () => {
    const g = agruparPorFamilia(
      [
        { n: "Valla 10", c: "vallas" },
        { n: "Valla 2", c: "Vallas" },
        { n: "Foco", c: "" },
        { n: "WC", c: "Aseos" },
      ],
      (x) => x.c,
      (x) => x.n,
    ) as any[]
    expect(g.map((x) => x.nombre)).toEqual(["Aseos", "Vallas", SIN_FAMILIA])
    expect(g[1].articulos.map((x: any) => x.n)).toEqual(["Valla 2", "Valla 10"])
  })
})

describe("ruta óptima", () => {
  it("interpreta franjas horarias", () => {
    expect(parseVentana("de 9:00 a 11:30")).toEqual({ ini: 540, fin: 690 })
    expect(parseVentana("10h30")).toEqual({ ini: 610, fin: 650 })
    expect(parseVentana("por la mañana")).toEqual({ ini: 480, fin: 840 })
    expect(parseVentana("")).toEqual({})
  })
  it("formatea minutos como hora", () => {
    expect(hhmm(0)).toBe("00:00")
    expect(hhmm(605)).toBe("10:05")
  })
})

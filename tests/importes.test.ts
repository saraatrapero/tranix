import { describe, expect, it } from "vitest"
import { diasAlquiler, importeExtra, importeLinea, periodo, tarifaArticulo } from "@/lib/importes"

const L = (tipo_facturacion: string | null, cantidad = 2, precio_unitario = 100) => ({ cantidad, precio_unitario, tipo_facturacion })

describe("importes", () => {
  it.each([
    ["dia", 2000, "10 días"],
    [null, 2000, "10 días"],
    ["noche", 2000, "10 noches"],
    ["mes", 200, "1 mes"],
    ["evento", 200, "evento"],
    ["metro", 200, "metros"],
    ["hora", 200, "horas"],
    ["finSemana", 400, "2 f. sem."],
  ])("facturado por %s", (t, importe, texto) => {
    // Del viernes 01/01/2027 al lunes 11/01/2027
    expect(importeLinea(L(t), "2027-01-01", "2027-01-11")).toBe(importe)
    expect(periodo(t, "2027-01-01", "2027-01-11").texto).toBe(texto)
  })
  it("tres meses se cobran como tres, no como noventa días", () => {
    expect(importeLinea(L("mes", 1, 150), "2027-01-01", "2027-04-01")).toBe(450)
  })
  it("entregar y recoger el mismo día no sale a cero", () => {
    expect(diasAlquiler("2027-01-01", "2027-01-01")).toBe(1)
    expect(importeLinea(L("dia"), "2027-01-01", "2027-01-01")).toBe(200)
  })
  it("redondea a céntimos y admite importes en texto", () => {
    expect(importeLinea({ cantidad: "3", precio_unitario: "1.005" }, "2027-01-01", "2027-01-02")).toBe(3.02)
  })
  it("los extras respetan lo guardado, también si es cero", () => {
    expect(importeExtra({ cantidad: 2, precio_unitario: 10, subtotal: 0 }, 5)).toBe(0)
    expect(importeExtra({ cantidad: 2, precio_unitario: 10, tipo_calculo: "por_dia" }, 5)).toBe(100)
  })
})

describe("tarifaArticulo", () => {
  const t = (activos: Record<string, number>, precio_dia: number) =>
    tarifaArticulo({ precio_dia, precios: Object.fromEntries(["dia", "mes", "evento"].map((k) => [k, { activo: k in activos, valor: activos[k] ?? 0 }])) })
  it("un artículo con precio por mes no se cobra por día, aunque precio_dia guarde ese importe", () => {
    expect(t({ mes: 150 }, 150)).toEqual({ tipo_facturacion: "mes", precio_unitario: 150, unidad_facturacion: "por mes" })
    expect(importeLinea({ cantidad: 1, ...t({ mes: 150 }, 150) }, "2027-01-01", "2027-01-31")).toBe(150)
  })
  it("con varias tarifas manda la de día; sin tarifas, el precio suelto", () => {
    expect(t({ dia: 9, mes: 150 }, 150)).toMatchObject({ tipo_facturacion: "dia", precio_unitario: 9 })
    expect(t({ dia: 9 }, 12).precio_unitario).toBe(12)
    expect(tarifaArticulo({ precio_dia: 5, precios: null })).toMatchObject({ tipo_facturacion: "dia", precio_unitario: 5 })
    expect(tarifaArticulo({ precios: '{"evento":{"activo":true,"valor":600}}' })).toMatchObject({ tipo_facturacion: "evento", precio_unitario: 600 })
  })
})

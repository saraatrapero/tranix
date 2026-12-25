import { describe, expect, it } from "vitest"
import { calcularDeuda, tramoPorDias } from "@/lib/deuda"

describe("tramoPorDias", () => {
  it("clasifica por días vencidos", () => {
    expect(tramoPorDias(0)).toBe("al_corriente")
    expect(tramoPorDias(-5)).toBe("al_corriente")
    expect(tramoPorDias(1)).toBe("0-30")
    expect(tramoPorDias(30)).toBe("0-30")
    expect(tramoPorDias(31)).toBe("31-60")
    expect(tramoPorDias(61)).toBe("61-90")
    expect(tramoPorDias(91)).toBe("mas-90")
  })
})

describe("calcularDeuda", () => {
  const f = (id: string, cliente: string | null, venc: string, total: number, estado = "pendiente") => ({
    id,
    numero_factura: id,
    cliente_id: cliente,
    fecha_vencimiento: venc,
    total,
    estado,
  })

  it("suma solo facturas pendientes o vencidas y separa lo vencido", () => {
    const r = calcularDeuda(
      [
        f("F1", "A", "2026-12-01", 100), // 24 días vencida
        f("F2", "A", "2027-01-10", 50), // aún no vence
        f("F3", "B", "2026-09-01", 200.105, "vencida"), // 115 días
        f("F4", "B", "2026-09-01", 999, "pagada"), // no cuenta
        f("F5", "C", "2026-12-01", 0), // importe 0 no cuenta
      ],
      "2026-12-25",
    )
    expect(r.totalPendiente).toBe(350.11)
    expect(r.totalVencido).toBe(300.11)
    expect(r.numFacturasVencidas).toBe(2)
    expect(r.porTramo["0-30"]).toBe(100)
    expect(r.porTramo["mas-90"]).toBe(200.11)
    expect(r.porTramo.al_corriente).toBe(50)
    // ordenado por importe vencido
    expect(r.clientes.map((c) => c.cliente_id)).toEqual(["B", "A"])
    expect(r.clientes[1].maxDiasVencida).toBe(24)
  })

  it("agrupa las facturas sin cliente", () => {
    const r = calcularDeuda([f("F1", null, "2026-12-20", 10)], "2026-12-25")
    expect(r.clientes[0].cliente_id).toBeNull()
    expect(r.totalVencido).toBe(10)
  })
})

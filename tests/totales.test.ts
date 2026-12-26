import { beforeEach, expect, it, vi } from "vitest"

/** Base de datos en memoria con lo justo que usan estas acciones. */
let T: Record<string, any[]>
const consulta = (t: string) => {
  const filtros: [string, any][] = []
  let cambio: any = null
  let nuevas: any[] | null = null
  const ejecutar = () => {
    if (nuevas) {
      T[t].push(...nuevas)
      return nuevas
    }
    const filas = T[t].filter((f) => filtros.every(([c, v]) => f[c] === v))
    if (cambio) filas.forEach((f) => Object.assign(f, cambio))
    return filas
  }
  const q: any = {
    select: () => q,
    eq: (c: string, v: any) => (filtros.push([c, v]), q),
    update: (x: any) => ((cambio = x), q),
    insert: (x: any) => ((nuevas = [x].flat().map((f) => ({ id: `n${T[t].length}`, tipo_facturacion: "dia", ...f }))), q),
    single: async () => ({ data: ejecutar()[0], error: null }),
    maybeSingle: async () => ({ data: ejecutar()[0] ?? null, error: null }),
    then: (ok: any) => Promise.resolve({ data: ejecutar(), error: null }).then(ok),
  }
  return q
}
vi.mock("@/lib/supabase/server", () => ({ shouldUseSupabase: () => true, createServerClient: vi.fn(), createAdminClient: () => ({ from: consulta }) }))
vi.mock("@/lib/auth-helpers", () => ({ exigirModulo: async () => ({ ok: true, usuario: { roles: ["admin"] } }) }))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
import { recalcularTotalesReservaPublic } from "@/app/actions/extras-actions"
import { agregarItemPedido, updatePedido } from "@/app/actions/pedidos-actions"
import { updateReserva } from "@/app/actions/reservas-actions"

beforeEach(() => {
  const fechas = { fecha_inicio: "2027-01-01", fecha_fin: "2027-01-11" }
  const lineas = (c: string) => [
    { id: "a", [c]: "x", cantidad: 2, precio_unitario: 10, subtotal: 200, tipo_facturacion: "dia" },
    { id: "b", [c]: "x", cantidad: 1, precio_unitario: 300, subtotal: 300, tipo_facturacion: "mes" },
  ]
  const extras = (c: string) => [
    { id: "e", [c]: "x", cantidad: 1, precio_unitario: 100, subtotal: 100, tipo_calculo: "fijo" },
    { id: "f", [c]: "x", cantidad: 1, precio_unitario: 5, subtotal: 50, tipo_calculo: "por_dia" },
  ]
  T = {
    clientes: [{ id: "c10", tipo_iva: 10 }],
    reservas: [{ id: "x", ...fechas }], pedidos: [{ id: "x", ...fechas }],
    items_reserva: lineas("reserva_id"), items_pedido: lineas("pedido_id"), extras_reserva: extras("reserva_id"), extras_pedido: extras("pedido_id"),
  }
})

it("una reserva con extras no multiplica dos veces por los días", async () => {
  await recalcularTotalesReservaPublic("x")
  expect(T.reservas[0].subtotal).toBe(650)
  expect(T.reservas[0].total).toBeCloseTo(786.5)
})

it.each([
  ["reserva", updateReserva, "reservas", "items_reserva"],
  ["pedido", updatePedido, "pedidos", "items_pedido"],
] as const)("al cambiar cantidad y fechas de %s se recalculan líneas, extras por día y total", async (_, actualizar, cab, items) => {
  const r = await actualizar("x", { fecha_inicio: "2027-01-01", fecha_fin: "2027-01-06", items: [{ id: "a", cantidad: 3 }, { id: "b", cantidad: 1 }] })
  expect(r.success).toBe(true)
  expect(T[items].map((i) => i.subtotal)).toEqual([150, 300])
  expect(T[cab][0].subtotal).toBe(150 + 300 + 100 + 25)
})

it("un artículo añadido a un pedido cuenta sus días y entra en el total", async () => {
  await agregarItemPedido("x", { articulo_id: "1", articulo_codigo: "V", articulo_nombre: "Valla", cantidad: 4, precio_unitario: 1 })
  expect(T.items_pedido[2].subtotal).toBe(40)
  expect(T.pedidos[0].subtotal).toBe(690)
})

it("el recálculo respeta el IVA de la ficha del cliente", async () => {
  T.reservas[0].cliente_id = "c10"
  await recalcularTotalesReservaPublic("x")
  expect(T.reservas[0]).toMatchObject({ subtotal: 650, iva: 65, total: 715 })
})

it("un artículo por mes añadido al editar se cobra por meses", async () => {
  await agregarItemPedido("x", { articulo_id: "2", articulo_codigo: "C", articulo_nombre: "Caseta", cantidad: 2, precio_unitario: 150, tipo_facturacion: "mes", unidad_facturacion: "por mes" })
  expect(T.items_pedido[2]).toMatchObject({ subtotal: 300, tipo_facturacion: "mes" })
})

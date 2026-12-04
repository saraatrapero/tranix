/**
 * Agente de control de deuda: lógica pura (sin acceso a BD) para poder testearla.
 * Una factura está en deuda si su estado es "pendiente" o "vencida"
 * (no pagada ni cancelada). Está vencida si fecha_vencimiento < hoy.
 */

export interface FacturaDeuda {
  id: string
  numero_factura: string
  cliente_id: string | null
  fecha_emision?: string | null
  fecha_vencimiento: string
  total: number | string | null
  estado: string
}

export type Tramo = "al_corriente" | "0-30" | "31-60" | "61-90" | "mas-90"

export interface FacturaClasificada extends FacturaDeuda {
  importe: number
  diasVencida: number
  tramo: Tramo
}

export interface DeudaCliente {
  cliente_id: string | null
  facturas: FacturaClasificada[]
  total: number
  vencido: number
  maxDiasVencida: number
}

export interface ResumenDeuda {
  fecha: string
  totalPendiente: number
  totalVencido: number
  numFacturasVencidas: number
  porTramo: Record<Tramo, number>
  clientes: DeudaCliente[] // ordenados por importe vencido desc
}

const ESTADOS_EN_DEUDA = new Set(["pendiente", "vencida"])

function aDia(fecha: string): number {
  // Compara solo el día (UTC) para evitar saltos por zona horaria
  const [y, m, d] = fecha.slice(0, 10).split("-").map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

export function tramoPorDias(dias: number): Tramo {
  if (dias <= 0) return "al_corriente"
  if (dias <= 30) return "0-30"
  if (dias <= 60) return "31-60"
  if (dias <= 90) return "61-90"
  return "mas-90"
}

const redondear = (n: number) => Math.round(n * 100) / 100

export function calcularDeuda(facturas: FacturaDeuda[], hoy: string): ResumenDeuda {
  const hoyDia = aDia(hoy)
  const porTramo: Record<Tramo, number> = {
    al_corriente: 0,
    "0-30": 0,
    "31-60": 0,
    "61-90": 0,
    "mas-90": 0,
  }
  const mapa = new Map<string, DeudaCliente>()

  for (const f of facturas) {
    if (!ESTADOS_EN_DEUDA.has(f.estado)) continue
    const importe = Number(f.total) || 0
    if (importe <= 0 || !f.fecha_vencimiento) continue

    const diasVencida = hoyDia - aDia(f.fecha_vencimiento)
    const tramo = tramoPorDias(diasVencida)
    porTramo[tramo] += importe

    const clave = f.cliente_id ?? "sin-cliente"
    let c = mapa.get(clave)
    if (!c) {
      c = { cliente_id: f.cliente_id, facturas: [], total: 0, vencido: 0, maxDiasVencida: 0 }
      mapa.set(clave, c)
    }
    c.facturas.push({ ...f, importe, diasVencida: Math.max(diasVencida, 0), tramo })
    c.total += importe
    if (diasVencida > 0) {
      c.vencido += importe
      c.maxDiasVencida = Math.max(c.maxDiasVencida, diasVencida)
    }
  }

  const clientes = [...mapa.values()]
    .map((c) => ({ ...c, total: redondear(c.total), vencido: redondear(c.vencido) }))
    .sort((a, b) => b.vencido - a.vencido || b.total - a.total)

  for (const k of Object.keys(porTramo) as Tramo[]) porTramo[k] = redondear(porTramo[k])

  return {
    fecha: hoy,
    totalPendiente: redondear(clientes.reduce((s, c) => s + c.total, 0)),
    totalVencido: redondear(clientes.reduce((s, c) => s + c.vencido, 0)),
    numFacturasVencidas: clientes.reduce((s, c) => s + c.facturas.filter((f) => f.diasVencida > 0).length, 0),
    porTramo,
    clientes,
  }
}

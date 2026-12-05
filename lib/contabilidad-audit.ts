/**
 * Agente de auditoría contable / Verifactu (lógica pura, testeable).
 * Detecta: cadena de hashes rota o manipulada, importes descuadrados,
 * duplicados, facturas sin registro Verifactu y registros sin libro de IVA.
 *
 * Nota: recalcula el hash con la MISMA fórmula que usa la app
 * (contabilidad-actions: nif|numero|fecha|total|hash_anterior). Esa fórmula
 * es una simplificación: no garantiza el formato oficial de huella de la AEAT.
 */

export interface RegistroVF {
  id: string
  factura_id: string | null
  numero_factura: string
  nif_emisor: string
  fecha_expedicion: string
  base_imponible: number | string
  cuota_iva: number | string
  tipo_iva: number | string
  total_factura: number | string
  hash_factura: string
  hash_anterior: string | null
  created_at: string
}

export interface FacturaAud {
  id: string
  numero_factura: string
  estado: string
  total: number | string | null
}

export interface LibroAud {
  registro_verifactu_id: string | null
  factura_id: string | null
}

export type TipoHallazgo =
  | "hash_no_coincide"
  | "cadena_rota"
  | "primer_registro_con_anterior"
  | "importes_descuadrados"
  | "iva_incoherente"
  | "numero_duplicado"
  | "factura_sin_registro"
  | "total_distinto_factura"
  | "sin_libro_iva"

export interface Hallazgo {
  tipo: TipoHallazgo
  gravedad: "alta" | "media"
  numero_factura?: string
  detalle: string
}

export interface ResultadoAuditoria {
  registrosRevisados: number
  facturasRevisadas: number
  hallazgos: Hallazgo[]
  resumen: Record<TipoHallazgo, number>
  ok: boolean
}

const TOL = 0.011
const num = (v: unknown) => Number(v) || 0

async function sha256(texto: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

export async function hashEsperado(r: Pick<RegistroVF, "nif_emisor" | "numero_factura" | "fecha_expedicion" | "total_factura" | "hash_anterior">) {
  const fecha = String(r.fecha_expedicion).slice(0, 10)
  return sha256(`${r.nif_emisor}|${r.numero_factura}|${fecha}|${num(r.total_factura).toFixed(2)}|${r.hash_anterior || "INICIO"}`)
}

export async function auditarVerifactu(
  registros: RegistroVF[],
  facturas: FacturaAud[],
  libro: LibroAud[],
): Promise<ResultadoAuditoria> {
  const h: Hallazgo[] = []
  const orden = [...registros].sort((a, b) => a.created_at.localeCompare(b.created_at))

  const vistos = new Map<string, number>()
  for (let i = 0; i < orden.length; i++) {
    const r = orden[i]
    const prev = i > 0 ? orden[i - 1] : null

    if (!prev && r.hash_anterior) {
      h.push({ tipo: "primer_registro_con_anterior", gravedad: "media", numero_factura: r.numero_factura, detalle: "El primer registro declara un hash anterior que no existe" })
    }
    if (prev && (r.hash_anterior || null) !== prev.hash_factura) {
      h.push({ tipo: "cadena_rota", gravedad: "alta", numero_factura: r.numero_factura, detalle: `hash_anterior no coincide con el registro previo (${prev.numero_factura})` })
    }
    if ((await hashEsperado(r)) !== r.hash_factura) {
      h.push({ tipo: "hash_no_coincide", gravedad: "alta", numero_factura: r.numero_factura, detalle: "El hash almacenado no corresponde a los datos del registro (posible manipulación o cambio posterior)" })
    }

    const base = num(r.base_imponible), cuota = num(r.cuota_iva), total = num(r.total_factura), tipo = num(r.tipo_iva)
    if (Math.abs(base + cuota - total) > TOL) {
      h.push({ tipo: "importes_descuadrados", gravedad: "alta", numero_factura: r.numero_factura, detalle: `base ${base} + cuota ${cuota} != total ${total}` })
    }
    if (Math.abs((base * tipo) / 100 - cuota) > TOL * 2) {
      h.push({ tipo: "iva_incoherente", gravedad: "media", numero_factura: r.numero_factura, detalle: `cuota ${cuota} no equivale a ${tipo}% de la base ${base}` })
    }

    vistos.set(r.numero_factura, (vistos.get(r.numero_factura) ?? 0) + 1)
  }
  for (const [n, c] of vistos) {
    if (c > 1) h.push({ tipo: "numero_duplicado", gravedad: "alta", numero_factura: n, detalle: `${c} registros Verifactu con el mismo número` })
  }

  const porFactura = new Map(orden.filter((r) => r.factura_id).map((r) => [r.factura_id as string, r]))
  for (const f of facturas) {
    if (f.estado === "cancelada") continue
    const r = porFactura.get(f.id)
    if (!r) {
      h.push({ tipo: "factura_sin_registro", gravedad: "alta", numero_factura: f.numero_factura, detalle: "Factura emitida sin registro Verifactu" })
    } else if (Math.abs(num(f.total) - num(r.total_factura)) > TOL) {
      h.push({ tipo: "total_distinto_factura", gravedad: "alta", numero_factura: f.numero_factura, detalle: `La factura suma ${num(f.total)} y el registro ${num(r.total_factura)}` })
    }
  }

  const enLibro = new Set(libro.map((l) => l.registro_verifactu_id).filter(Boolean) as string[])
  for (const r of orden) {
    if (!enLibro.has(r.id)) h.push({ tipo: "sin_libro_iva", gravedad: "media", numero_factura: r.numero_factura, detalle: "Registro Verifactu sin apunte en el libro de IVA emitidas" })
  }

  const resumen = {} as Record<TipoHallazgo, number>
  for (const t of ["hash_no_coincide","cadena_rota","primer_registro_con_anterior","importes_descuadrados","iva_incoherente","numero_duplicado","factura_sin_registro","total_distinto_factura","sin_libro_iva"] as TipoHallazgo[]) resumen[t] = 0
  for (const x of h) resumen[x.tipo]++

  return { registrosRevisados: orden.length, facturasRevisadas: facturas.length, hallazgos: h, resumen, ok: h.length === 0 }
}

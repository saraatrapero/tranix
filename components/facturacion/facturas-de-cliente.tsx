"use client"

import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { getFacturas } from "@/app/actions/facturacion-actions"

const eur = (n: number) => `€${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fecha = (f?: string | null) => (f ? new Date(f).toLocaleDateString("es-ES") : "-")
const color: Record<string, string> = {
  pendiente: "bg-orange-100 text-orange-800",
  pagada: "bg-green-100 text-green-800",
  vencida: "bg-red-100 text-red-800",
  cancelada: "bg-gray-100 text-gray-800",
}

/** Facturas emitidas a UN cliente (para su ficha). */
export function FacturasDeCliente({ clienteId }: { clienteId: string }) {
  const [facturas, setFacturas] = useState<any[] | null>(null)
  useEffect(() => {
    getFacturas()
      .then((r: any) => setFacturas((r?.data || []).filter((f: any) => String(f.cliente_id) === String(clienteId))))
      .catch(() => setFacturas([]))
  }, [clienteId])
  if (facturas === null) return <p className="text-sm text-gray-500">Cargando facturas...</p>
  if (facturas.length === 0) return <p className="text-sm text-gray-500">Este cliente no tiene facturas.</p>
  return (
    <div className="divide-y">
      {facturas.map((f) => (
        <div key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-medium truncate">{f.numero_factura}</p>
            <p className="text-xs text-gray-500">{fecha(f.fecha_emision)}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Badge className={color[f.estado] || "bg-gray-100 text-gray-800"}>{f.estado}</Badge>
            <span className="font-semibold">{eur(Number(f.total) || 0)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

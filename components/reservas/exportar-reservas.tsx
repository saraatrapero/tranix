"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { getReservas } from "@/app/actions/reservas-actions"

export function ExportarReservasButton() {
  const [cargando, setCargando] = useState(false)

  const exportar = async () => {
    setCargando(true)
    try {
      const r: any = await getReservas()
      const reservas: any[] = r?.success && Array.isArray(r.data) ? r.data : []
      if (!r?.success) return toast.error(r?.error || "No se pudieron cargar las reservas")
      if (reservas.length === 0) return toast.info("No hay reservas para exportar")

      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
      const cab = ["Nº reserva", "Cliente", "Empresa", "Email", "Teléfono", "Evento", "Estado", "Fecha inicio", "Fecha fin", "Artículos", "Total", "Creada"]
      const filas = reservas.map((x) =>
        [
          esc(x.numero_reserva),
          esc(x.cliente_nombre),
          esc(x.cliente_empresa),
          esc(x.cliente_email),
          esc(x.cliente_telefono),
          esc(x.nombre_evento),
          esc(x.estado),
          esc(x.fecha_inicio ? String(x.fecha_inicio).slice(0, 10) : ""),
          esc(x.fecha_fin ? String(x.fecha_fin).slice(0, 10) : ""),
          Array.isArray(x.items_reserva) ? x.items_reserva.reduce((s: number, i: any) => s + Number(i.cantidad || 0), 0) : 0,
          Number(x.total ?? 0),
          esc(x.created_at ? String(x.created_at).slice(0, 10) : ""),
        ].join(","),
      )
      const csv = "﻿" + [cab.join(","), ...filas].join("\r\n")
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `reservas_${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success(`${reservas.length} reservas exportadas`)
    } finally {
      setCargando(false)
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={exportar} disabled={cargando}>
      {cargando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
      Exportar CSV
    </Button>
  )
}

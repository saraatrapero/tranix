"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { getReservas } from "@/app/actions/reservas-actions"

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

const COLOR: Record<string, string> = {
  pendiente: "bg-amber-100 text-amber-900 border-amber-300",
  confirmada: "bg-green-100 text-green-900 border-green-300",
  convertida: "bg-blue-100 text-blue-900 border-blue-300",
  cancelada: "bg-gray-100 text-gray-500 border-gray-300 line-through",
  expirada: "bg-gray-100 text-gray-500 border-gray-300",
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export function ReservasCalendario() {
  const [mes, setMes] = useState(() => {
    const h = new Date()
    return new Date(h.getFullYear(), h.getMonth(), 1)
  })
  const [reservas, setReservas] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [verCanceladas, setVerCanceladas] = useState(false)
  const [dia, setDia] = useState<string | null>(null)

  useEffect(() => {
    getReservas()
      .then((r: any) => {
        if (r?.success) setReservas(r.data || [])
        else setError(r?.error || "No se pudieron cargar las reservas")
      })
      .catch(() => setError("Error de conexión"))
      .finally(() => setCargando(false))
  }, [])

  const visibles = useMemo(() => reservas.filter((r) => verCanceladas || !["cancelada", "expirada"].includes(r.estado)), [reservas, verCanceladas])

  // Celdas del mes (semana empieza en lunes)
  const celdas = useMemo(() => {
    const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const offset = (primero.getDay() + 6) % 7
    const diasMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate()
    const total = Math.ceil((offset + diasMes) / 7) * 7
    return Array.from({ length: total }, (_, i) => {
      const n = i - offset + 1
      return n >= 1 && n <= diasMes ? iso(new Date(mes.getFullYear(), mes.getMonth(), n)) : null
    })
  }, [mes])

  const delDia = (f: string) =>
    visibles.filter((r) => {
      const ini = String(r.fecha_inicio || "").slice(0, 10)
      const fin = String(r.fecha_fin || r.fecha_inicio || "").slice(0, 10)
      return ini && ini <= f && f <= fin
    })

  const hoy = iso(new Date())
  const seleccion = dia ? delDia(dia) : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mes anterior">
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <h2 className="text-xl font-semibold w-48 text-center">
          {MESES[mes.getMonth()]} {mes.getFullYear()}
        </h2>
        <Button variant="outline" size="sm" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Mes siguiente">
          <ChevronRight className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const h = new Date()
            setMes(new Date(h.getFullYear(), h.getMonth(), 1))
          }}
        >
          Hoy
        </Button>
        <label className="flex items-center gap-2 text-sm ml-auto">
          <input type="checkbox" checked={verCanceladas} onChange={(e) => setVerCanceladas(e.target.checked)} />
          Ver canceladas
        </label>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {["pendiente", "confirmada", "convertida"].map((e) => (
          <span key={e} className={`px-2 py-0.5 rounded border ${COLOR[e]}`}>
            {e}
          </span>
        ))}
      </div>

      {cargando && (
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Cargando reservas...
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-7 border border-gray-200 rounded-lg overflow-hidden bg-white">
        {DIAS.map((d) => (
          <div key={d} className="text-center text-xs font-medium py-2 bg-gray-50 border-b border-gray-200 text-gray-600">
            {d}
          </div>
        ))}
        {celdas.map((f, i) => {
          if (!f) return <div key={i} className="min-h-[84px] bg-gray-50/60 border-b border-r border-gray-100" />
          const lista = delDia(f)
          return (
            <button
              type="button"
              key={i}
              onClick={() => setDia(f === dia ? null : f)}
              className={`min-h-[84px] text-left p-1 border-b border-r border-gray-100 align-top hover:bg-indigo-50/50 ${f === dia ? "bg-indigo-50" : ""}`}
            >
              <span className={`text-xs inline-flex w-5 h-5 items-center justify-center rounded-full ${f === hoy ? "bg-indigo-600 text-white" : "text-gray-600"}`}>
                {Number(f.slice(8))}
              </span>
              <div className="mt-1 space-y-0.5">
                {lista.slice(0, 2).map((r) => (
                  <div key={r.id} className={`text-[10px] leading-tight truncate px-1 rounded border ${COLOR[r.estado] || COLOR.pendiente}`}>
                    {r.cliente_nombre || r.numero_reserva}
                  </div>
                ))}
                {lista.length > 2 && <div className="text-[10px] text-gray-500">+{lista.length - 2} más</div>}
              </div>
            </button>
          )
        })}
      </div>

      {dia && (
        <div className="border border-gray-200 rounded-lg bg-white p-4 space-y-2">
          <h3 className="font-semibold">{new Date(dia + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</h3>
          {seleccion.length === 0 && <p className="text-sm text-gray-500">No hay reservas este día.</p>}
          {seleccion.map((r) => (
            <Link key={r.id} href={`/reservas/${r.id}`} className="flex flex-wrap items-center gap-3 border border-gray-200 rounded p-2 hover:bg-gray-50">
              <span className="font-medium">{r.numero_reserva}</span>
              <span className="flex-1 min-w-[140px]">
                {r.cliente_nombre} {r.nombre_evento ? `· ${r.nombre_evento}` : ""}
              </span>
              <span className="text-xs text-gray-500">
                {String(r.fecha_inicio || "").slice(0, 10)} → {String(r.fecha_fin || "").slice(0, 10)}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded border ${COLOR[r.estado] || COLOR.pendiente}`}>{r.estado}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

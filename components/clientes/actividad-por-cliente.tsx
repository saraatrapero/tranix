"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Input } from "@/components/ui/input"
import { ChevronDown, ChevronRight, Loader2, Search } from "lucide-react"
import { getActividadPorCliente, type ClienteActividad, type MovimientoCliente } from "@/app/actions/actividad-clientes-actions"

const MODULOS: { clave: "reservas" | "pedidos" | "albaranes" | "facturas"; titulo: string; color: string }[] = [
  { clave: "reservas", titulo: "Reservas", color: "bg-amber-100 text-amber-900" },
  { clave: "pedidos", titulo: "Pedidos", color: "bg-blue-100 text-blue-900" },
  { clave: "albaranes", titulo: "Albaranes", color: "bg-purple-100 text-purple-900" },
  { clave: "facturas", titulo: "Facturas", color: "bg-green-100 text-green-900" },
]

const euro = (n?: number) => (n ? `${n.toFixed(2)} €` : "")
const fechaCorta = (f: string) => (f ? new Date(f).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" }) : "—")

function Fila({ m }: { m: MovimientoCliente }) {
  const contenido = (
    <div className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm border-b border-gray-100 last:border-b-0 hover:bg-gray-50">
      <span className="font-medium w-36 truncate">{m.numero}</span>
      <span className="flex-1 min-w-[140px] text-gray-600 truncate">{m.detalle}</span>
      <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700">{m.estado}</span>
      <span className="w-24 text-right">{euro(m.total)}</span>
      <span className="text-xs text-gray-500 w-24 text-right">{fechaCorta(m.fecha)}</span>
    </div>
  )
  return m.ruta ? <Link href={m.ruta}>{contenido}</Link> : contenido
}

export function ActividadPorCliente() {
  const [datos, setDatos] = useState<ClienteActividad[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [busqueda, setBusqueda] = useState("")
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [modulosAbiertos, setModulosAbiertos] = useState<Set<string>>(new Set())

  useEffect(() => {
    getActividadPorCliente()
      .then((r) => {
        if (r.success) setDatos(r.data)
        else setError(r.error || "No se pudo cargar")
      })
      .catch(() => setError("Error de conexión"))
      .finally(() => setCargando(false))
  }, [])

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return datos
    return datos.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.empresa.toLowerCase().includes(q) ||
        MODULOS.some((m) => c[m.clave].some((x) => x.numero.toLowerCase().includes(q))),
    )
  }, [datos, busqueda])

  const alternar = (set: Set<string>, setSet: (s: Set<string>) => void, k: string) => {
    const n = new Set(set)
    n.has(k) ? n.delete(k) : n.add(k)
    setSet(n)
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
        <Input className="pl-9" placeholder="Buscar cliente, empresa o nº de documento..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>

      {cargando && (
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Cargando actividad...
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!cargando && !error && filtrados.length === 0 && <p className="text-sm text-gray-500">No hay clientes con actividad.</p>}

      <div className="space-y-2">
        {filtrados.map((c) => {
          const abierto = abiertos.has(c.clave)
          return (
            <div key={c.clave} className="border border-gray-200 rounded-lg bg-white">
              <button type="button" className="w-full flex flex-wrap items-center gap-3 p-3 text-left" onClick={() => alternar(abiertos, setAbiertos, c.clave)}>
                {abierto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <div className="flex-1 min-w-[180px]">
                  <p className="font-semibold">{c.nombre}</p>
                  {c.empresa && c.empresa !== c.nombre && <p className="text-xs text-gray-500">{c.empresa}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {MODULOS.filter((m) => c[m.clave].length > 0).map((m) => (
                    <span key={m.clave} className={`text-xs px-2 py-0.5 rounded ${m.color}`}>
                      {c[m.clave].length} {m.titulo.toLowerCase()}
                    </span>
                  ))}
                </div>
                <span className="text-xs text-gray-500 w-40 text-right">Último movimiento: {fechaCorta(c.ultimoMovimiento)}</span>
              </button>

              {abierto && (
                <div className="border-t border-gray-200 p-3 space-y-2">
                  {MODULOS.filter((m) => c[m.clave].length > 0).map((m) => {
                    const k = `${c.clave}:${m.clave}`
                    // Por defecto cada módulo se ve abierto; se pliega al pulsar
                    const plegado = modulosAbiertos.has(k)
                    return (
                      <div key={m.clave} className="border border-gray-200 rounded">
                        <button
                          type="button"
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium bg-gray-50 text-left"
                          onClick={() => alternar(modulosAbiertos, setModulosAbiertos, k)}
                        >
                          {plegado ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          {m.titulo} ({c[m.clave].length})
                        </button>
                        {!plegado && c[m.clave].map((x) => <Fila key={x.id} m={x} />)}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

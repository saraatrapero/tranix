"use client"

import { useMemo, useState, type ReactNode } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"

export interface ClienteClave {
  clave: string
  nombre: string
  empresa?: string
}

const euro = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n)
const fechaCorta = (f: string) => (f ? new Date(f).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" }) : "—")

export const claveCliente = (id: any, nombre: any, empresa?: any): ClienteClave => {
  const n = String(nombre || empresa || "").trim()
  return {
    clave: id ? `id:${id}` : `n:${n.toLowerCase().replace(/\s+/g, " ") || "sin-cliente"}`,
    nombre: n || "Sin cliente",
    empresa: empresa ? String(empresa) : undefined,
  }
}

/**
 * Agrupa los elementos de un módulo por cliente (desplegable) y ordena los clientes
 * por su último movimiento. Dentro de cada cliente, lo más reciente primero.
 */
export function AgrupadoPorCliente<T>({
  items,
  getCliente,
  getFecha,
  getTotal,
  renderItem,
  etiqueta,
  abrirTodo = false,
}: {
  items: T[]
  getCliente: (t: T) => ClienteClave
  getFecha: (t: T) => string
  getTotal?: (t: T) => number
  renderItem: (t: T) => ReactNode
  etiqueta: string
  /** Abre todos los clientes (por ejemplo al buscar) */
  abrirTodo?: boolean
}) {
  const [agrupar, setAgrupar] = useState(true)
  const [manual, setManual] = useState<Record<string, boolean>>({})

  const grupos = useMemo(() => {
    const mapa = new Map<string, { cliente: ClienteClave; items: { t: T; fecha: string }[]; ultimo: string; total: number }>()
    for (const t of items) {
      const c = getCliente(t)
      const fecha = getFecha(t) || ""
      let g = mapa.get(c.clave)
      if (!g) {
        g = { cliente: c, items: [], ultimo: "", total: 0 }
        mapa.set(c.clave, g)
      }
      g.items.push({ t, fecha })
      if (fecha > g.ultimo) g.ultimo = fecha
      if (getTotal) g.total += Number(getTotal(t)) || 0
    }
    const lista = [...mapa.values()]
    for (const g of lista) g.items.sort((a, b) => b.fecha.localeCompare(a.fecha))
    return lista.sort((a, b) => b.ultimo.localeCompare(a.ultimo))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])

  const abiertoPorDefecto = abrirTodo || grupos.length <= 2

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-gray-600 w-fit cursor-pointer">
        <input type="checkbox" checked={agrupar} onChange={(e) => setAgrupar(e.target.checked)} />
        Agrupar por cliente ({grupos.length} clientes)
      </label>

      {!agrupar ? (
        <div className="space-y-4">{items.map((t, i) => <div key={i}>{renderItem(t)}</div>)}</div>
      ) : (
        grupos.map((g) => {
          const abierto = manual[g.cliente.clave] ?? abiertoPorDefecto
          return (
            <div key={g.cliente.clave} className="border border-gray-200 rounded-lg bg-white">
              <button
                type="button"
                className="w-full flex flex-wrap items-center gap-3 p-3 text-left hover:bg-gray-50 rounded-lg"
                onClick={() => setManual((m) => ({ ...m, [g.cliente.clave]: !abierto }))}
              >
                {abierto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <div className="flex-1 min-w-[160px]">
                  <p className="font-semibold">{g.cliente.nombre}</p>
                  {g.cliente.empresa && g.cliente.empresa !== g.cliente.nombre && <p className="text-xs text-gray-500">{g.cliente.empresa}</p>}
                </div>
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 text-indigo-900">
                  {g.items.length} {etiqueta}
                </span>
                {getTotal && <span className="text-sm font-medium">{euro(g.total)}</span>}
                <span className="text-xs text-gray-500">Último movimiento: {fechaCorta(g.ultimo)}</span>
              </button>
              {abierto && (
                <div className="space-y-4 p-3 pt-0 border-t border-gray-100">
                  <div className="pt-3 space-y-4">
                    {g.items.map(({ t }, i) => (
                      <div key={i}>{renderItem(t)}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}

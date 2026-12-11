"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2 } from "lucide-react"
import { getRutaDia, type Parada } from "@/app/actions/rutas-actions"

const hoy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function RutasPanel() {
  const [fecha, setFecha] = useState(hoy())
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState("")
  const [res, setRes] = useState<{ paradas: Parada[]; kmTotal: number; minutosTotal: number; mapsUrl?: string } | null>(null)

  const calcular = async () => {
    setCargando(true)
    setError("")
    const r = await getRutaDia(fecha)
    setCargando(false)
    if (!r.success) {
      setRes(null)
      return setError(r.error || "No se pudo calcular la ruta")
    }
    setRes({ paradas: r.paradas || [], kmTotal: r.kmTotal || 0, minutosTotal: r.minutosTotal || 0, mapsUrl: r.mapsUrl })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div><label className="text-xs text-gray-500">Día</label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
        <Button onClick={calcular} disabled={cargando}>{cargando ? "Calculando..." : "Calcular ruta"}</Button>
        {res && res.paradas.length > 0 && <Button variant="outline" onClick={() => window.print()}>Imprimir hoja de ruta</Button>}
        {res?.mapsUrl && <a href={res.mapsUrl} target="_blank" rel="noreferrer"><Button variant="outline">Abrir en Google Maps</Button></a>}
      </div>
      {cargando && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Localizando direcciones (puede tardar unos segundos)...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {res && (
        <>
          <h2 className="hidden print:block text-xl font-bold">Hoja de ruta · {new Date(fecha).toLocaleDateString("es-ES")}</h2>
          {res.paradas.length === 0 ? (
            <p className="text-sm text-gray-500">No hay entregas ni recogidas ese día.</p>
          ) : (
            <>
              <p className="text-sm">
                <strong>{res.paradas.length}</strong> paradas · <strong>{res.kmTotal} km</strong> ida y vuelta · aprox. <strong>{Math.floor(res.minutosTotal / 60)} h {res.minutosTotal % 60} min</strong> conduciendo
              </p>
              <div className="space-y-2">
                {res.paradas.map((p) => (
                  <div key={p.pedidoId + p.tipo} className="border border-gray-200 rounded-lg bg-white p-3 flex flex-wrap items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-sm flex items-center justify-center">{p.orden}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${p.tipo === "entrega" ? "bg-blue-100 text-blue-900" : "bg-purple-100 text-purple-900"}`}>{p.tipo === "entrega" ? "Entrega" : "Recogida"}</span>
                    <div className="flex-1 min-w-[200px]">
                      <p className="font-medium">{p.cliente} <span className="text-gray-500 font-normal">· {p.numero}{p.evento ? ` · ${p.evento}` : ""}</span></p>
                      <p className="text-sm text-gray-600">{p.direccion || "Sin dirección"}{!p.localizada && p.direccion ? " (no localizada en el mapa)" : ""}</p>
                    </div>
                    {p.kmDesdeAnterior !== undefined && <span className="text-xs text-gray-500">+{p.kmDesdeAnterior} km</span>}
                    {p.telefono && <a className="text-sm text-indigo-600 underline print:no-underline" href={`tel:${p.telefono}`}>{p.telefono}</a>}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

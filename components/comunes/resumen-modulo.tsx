"use client"

import { useState, type ReactNode } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChevronDown, ChevronUp, BarChart3, Loader2 } from "lucide-react"

export const eur = (n: number) => `€${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const eur0 = (n: number) => `€${Math.round(n).toLocaleString("es-ES")}`
export const num = (v: unknown) => Number(v) || 0
export const dia = (v: unknown) => (v ? String(v).slice(0, 10) : "")
export const fechaES = (v: unknown) => (v ? new Date(dia(v)).toLocaleDateString("es-ES") : "-")
export const hoyISO = () => new Date().toISOString().slice(0, 10)
export const masDias = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)

/** Panel de resumen plegable (cerrado por defecto). Carga los datos solo la primera vez que se abre. */
export function ResumenPlegable<T>({
  titulo = "Resumen",
  cargar,
  children,
}: {
  titulo?: string
  cargar: () => Promise<T>
  children: (datos: T) => ReactNode
}) {
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState<T | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState("")

  const alternar = async () => {
    const abrir = !abierto
    setAbierto(abrir)
    if (abrir && datos === null && !cargando) {
      setCargando(true)
      try {
        setDatos(await cargar())
      } catch {
        setError("No se pudo cargar el resumen")
      } finally {
        setCargando(false)
      }
    }
  }

  return (
    <Card className="bg-white">
      <button type="button" onClick={alternar} className="flex w-full items-center justify-between p-4 text-left">
        <span className="flex items-center gap-2 font-semibold">
          <BarChart3 className="w-4 h-4" /> {titulo}
        </span>
        {abierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {abierto && (
        <CardContent className="space-y-4 pt-0">
          {cargando && (
            <p className="text-sm text-gray-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Calculando...
            </p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          {datos !== null && children(datos)}
        </CardContent>
      )}
    </Card>
  )
}

export function Kpi({ titulo, valor, nota, tono }: { titulo: string; valor: string | number; nota?: string; tono?: "ok" | "mal" | "aviso" }) {
  const color = tono === "mal" ? "text-red-600" : tono === "ok" ? "text-green-600" : tono === "aviso" ? "text-orange-600" : "text-gray-900"
  return (
    <div className="rounded-lg border bg-gray-50 p-3">
      <p className="text-xs text-gray-500">{titulo}</p>
      <p className={`text-xl font-bold mt-0.5 ${color}`}>{valor}</p>
      {nota && <p className="text-xs text-gray-500 mt-0.5">{nota}</p>}
    </div>
  )
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{children}</div>
}

export function Bloque({ titulo, vacio, children }: { titulo: string; vacio?: string; children?: ReactNode }) {
  return (
    <Card className="bg-white">
      <CardHeader className="pb-2"><CardTitle className="text-sm">{titulo}</CardTitle></CardHeader>
      <CardContent className="space-y-1.5">
        {children}
        {vacio && <p className="text-sm text-gray-500">{vacio}</p>}
      </CardContent>
    </Card>
  )
}

export function Fila({ izq, der, tono }: { izq: ReactNode; der?: ReactNode; tono?: "mal" }) {
  return (
    <div className="flex justify-between gap-2 text-sm">
      <span className="truncate">{izq}</span>
      {der !== undefined && <b className={`shrink-0 ${tono === "mal" ? "text-red-600" : ""}`}>{der}</b>}
    </div>
  )
}

export function Dos({ children }: { children: ReactNode }) {
  return <div className="grid lg:grid-cols-2 gap-3">{children}</div>
}

export function topPor<T>(items: T[], clave: (i: T) => string, valor: (i: T) => number, n = 5) {
  const m = new Map<string, { nombre: string; total: number; n: number }>()
  for (const it of items) {
    const nombre = (clave(it) || "Sin nombre").trim() || "Sin nombre"
    const k = nombre.toLowerCase()
    const g = m.get(k) ?? { nombre, total: 0, n: 0 }
    g.total += valor(it)
    g.n++
    m.set(k, g)
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, n)
}

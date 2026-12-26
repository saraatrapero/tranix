"use client"
import { avisar } from "@/lib/avisos"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { ChevronDown, ChevronUp, FileText, Search } from "lucide-react"
import { getFacturasProveedor, urlDocumentoFactura } from "@/app/actions/facturas-proveedor-actions"

const eur = (n: number) => `€${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fecha = (f?: string | null) => (f ? new Date(f).toLocaleDateString("es-ES") : "-")

function Tabla({ facturas }: { facturas: any[] }) {
  const abrir = async (id: string) => {
    const r = await urlDocumentoFactura(id)
    if (r.success && r.url) window.open(r.url, "_blank")
    else avisar(r.error || "No se pudo abrir el archivo")
  }
  return (
    <div className="divide-y">
      {facturas.map((f) => (
        <div key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-medium truncate">{f.numero_factura || "Sin número"}</p>
            <p className="text-xs text-gray-500">{fecha(f.fecha_expedicion)}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-semibold">{eur(Number(f.total_factura) || 0)}</span>
            {f.documento_url && (
              <Button size="sm" variant="outline" onClick={() => abrir(f.id)}>
                <FileText className="w-4 h-4 mr-1" /> PDF
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Facturas recibidas, agrupadas por proveedor (contraídas por defecto). */
export function FacturasProveedorPanel() {
  const [facturas, setFacturas] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [busqueda, setBusqueda] = useState("")
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())

  useEffect(() => {
    getFacturasProveedor({ limite: 1000 })
      .then((r: any) => (r.success ? setFacturas(r.data || []) : setError(r.error || "No se pudieron cargar las facturas")))
      .catch(() => setError("No se pudieron cargar las facturas"))
      .finally(() => setCargando(false))
  }, [])

  const grupos = useMemo(() => {
    const m = new Map<string, { key: string; nombre: string; nif: string; items: any[]; total: number }>()
    for (const f of facturas) {
      const nif = (f.nif_proveedor || "").trim().toUpperCase()
      const key = f.proveedor_id || nif || (f.nombre_proveedor || "sin-proveedor").toLowerCase()
      const g = m.get(key) ?? { key, nombre: f.nombre_proveedor || "Sin proveedor", nif, items: [] as any[], total: 0 }
      g.items.push(f)
      g.total += Number(f.total_factura) || 0
      m.set(key, g)
    }
    const q = busqueda.toLowerCase().trim()
    return [...m.values()]
      .filter((g) => !q || `${g.nombre} ${g.nif}`.toLowerCase().includes(q))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
  }, [facturas, busqueda])

  const alternar = (k: string) =>
    setAbiertos((s) => {
      const n = new Set(s)
      n.has(k) ? n.delete(k) : n.add(k)
      return n
    })

  if (cargando) return <p className="text-sm text-gray-500">Cargando facturas de proveedores...</p>
  if (error) return <p className="text-sm text-red-600">{error}</p>

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
        <Input className="pl-9" placeholder="Buscar proveedor o NIF" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>
      {grupos.length === 0 && (
        <p className="text-sm text-gray-500">No hay facturas de proveedores. Se añaden desde Proveedores → Contabilizar factura.</p>
      )}
      {grupos.map((g) => {
        const abierto = abiertos.has(g.key)
        return (
          <Card key={g.key} className="bg-white">
            <CardContent className="p-4">
              <button type="button" onClick={() => alternar(g.key)} className="flex w-full items-center justify-between gap-3 text-left">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{g.nombre}</p>
                  <p className="text-xs text-gray-500">
                    {g.nif ? `${g.nif} · ` : ""}
                    {g.items.length} {g.items.length === 1 ? "factura" : "facturas"}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold">{eur(g.total)}</span>
                  {abierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </button>
              {abierto && (
                <div className="mt-3 border-t pt-2">
                  <Tabla facturas={g.items} />
                </div>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

/** Facturas de UN proveedor (para su ficha). */
export function FacturasDeProveedor({ proveedorId, nif }: { proveedorId: string; nif?: string }) {
  const [facturas, setFacturas] = useState<any[] | null>(null)
  useEffect(() => {
    getFacturasProveedor({ proveedorId, nif, limite: 500 })
      .then((r: any) => setFacturas(r.data || []))
      .catch(() => setFacturas([]))
  }, [proveedorId, nif])
  if (facturas === null) return <p className="text-sm text-gray-500">Cargando facturas...</p>
  if (facturas.length === 0) return <p className="text-sm text-gray-500">Este proveedor no tiene facturas contabilizadas.</p>
  return <Tabla facturas={facturas} />
}

"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChevronDown, ChevronUp, Search } from "lucide-react"
import { getFacturas } from "@/app/actions/facturacion-actions"

interface FacturaCliente {
  id: string
  numero_factura: string
  cliente_id: string | null
  fecha_emision: string
  fecha_vencimiento: string
  total: number | string | null
  estado: string
  cliente?: { nombre?: string; apellidos?: string; empresa?: string; nif?: string; email?: string } | null
}

type Situacion = "todos" | "con_deuda" | "vencido" | "al_corriente"

const estadoColor: Record<string, string> = {
  pendiente: "bg-orange-100 text-orange-800",
  pagada: "bg-green-100 text-green-800",
  vencida: "bg-red-100 text-red-800",
  cancelada: "bg-gray-100 text-gray-800",
}
const estadoLabel: Record<string, string> = {
  pendiente: "Pendiente",
  pagada: "Pagada",
  vencida: "Vencida",
  cancelada: "Cancelada",
}

const eur = (n: number) => `€${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fecha = (f?: string | null) => (f ? new Date(f).toLocaleDateString("es-ES") : "-")

export function FacturacionPorCliente() {
  const [facturas, setFacturas] = useState<FacturaCliente[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [busqueda, setBusqueda] = useState("")
  const [situacion, setSituacion] = useState<Situacion>("todos")
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())

  useEffect(() => {
    getFacturas()
      .then((res: any) => {
        if (res?.success) setFacturas(res.data || [])
        else setError(res?.error || "No se pudieron cargar las facturas")
      })
      .catch(() => setError("No se pudieron cargar las facturas"))
      .finally(() => setCargando(false))
  }, [])

  const clientes = useMemo(() => {
    const hoy = new Date().toISOString().slice(0, 10)
    const mapa = new Map<string, any>()
    for (const f of facturas) {
      const key = f.cliente_id || "sin-cliente"
      const nombre = `${f.cliente?.nombre || ""} ${f.cliente?.apellidos || ""}`.trim() || "Sin cliente"
      if (!mapa.has(key)) {
        mapa.set(key, {
          key, nombre,
          empresa: f.cliente?.empresa || "",
          nif: f.cliente?.nif || "",
          facturas: [] as FacturaCliente[],
          facturado: 0, cobrado: 0, pendiente: 0, vencido: 0,
        })
      }
      const c = mapa.get(key)
      const importe = Number(f.total) || 0
      c.facturas.push(f)
      if (f.estado === "cancelada") continue
      c.facturado += importe
      if (f.estado === "pagada") c.cobrado += importe
      else {
        c.pendiente += importe
        const vencida = f.estado === "vencida" || (f.fecha_vencimiento && f.fecha_vencimiento.slice(0, 10) < hoy)
        if (vencida) c.vencido += importe
      }
    }
    return [...mapa.values()].sort((a, b) => b.vencido - a.vencido || b.pendiente - a.pendiente || a.nombre.localeCompare(b.nombre))
  }, [facturas])

  const filtrados = clientes.filter((c) => {
    const q = busqueda.toLowerCase().trim()
    if (q && !`${c.nombre} ${c.empresa} ${c.nif}`.toLowerCase().includes(q)) return false
    if (situacion === "con_deuda") return c.pendiente > 0
    if (situacion === "vencido") return c.vencido > 0
    if (situacion === "al_corriente") return c.pendiente === 0
    return true
  })

  const totales = filtrados.reduce(
    (t, c) => ({ facturado: t.facturado + c.facturado, pendiente: t.pendiente + c.pendiente, vencido: t.vencido + c.vencido }),
    { facturado: 0, pendiente: 0, vencido: 0 },
  )

  const alternar = (key: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev)
      s.has(key) ? s.delete(key) : s.add(key)
      return s
    })

  if (cargando) return <p className="text-sm text-muted-foreground">Cargando clientes...</p>
  if (error) return <p className="text-sm text-red-600">{error}</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar cliente, empresa o NIF..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <Select value={situacion} onValueChange={(v) => setSituacion(v as Situacion)}>
          <SelectTrigger className="sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos los clientes</SelectItem>
            <SelectItem value="con_deuda">Con importe pendiente</SelectItem>
            <SelectItem value="vencido">Con facturas vencidas</SelectItem>
            <SelectItem value="al_corriente">Al corriente de pago</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Facturado</p><p className="text-lg font-bold">{eur(totales.facturado)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Pendiente</p><p className="text-lg font-bold text-orange-600">{eur(totales.pendiente)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Vencido</p><p className="text-lg font-bold text-red-600">{eur(totales.vencido)}</p></CardContent></Card>
      </div>

      {filtrados.length === 0 && <p className="text-sm text-muted-foreground">No hay clientes con ese filtro.</p>}

      {filtrados.map((c) => {
        const abierto = abiertos.has(c.key)
        return (
          <Card key={c.key}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{c.nombre}{c.empresa && ` • ${c.empresa}`}</p>
                  <p className="text-xs text-muted-foreground">NIF: {c.nif || "N/A"} · {c.facturas.length} factura{c.facturas.length !== 1 && "s"}</p>
                </div>
                {c.vencido > 0 ? (
                  <Badge className="bg-red-100 text-red-800">Vencido</Badge>
                ) : c.pendiente > 0 ? (
                  <Badge className="bg-orange-100 text-orange-800">Pendiente</Badge>
                ) : (
                  <Badge className="bg-green-100 text-green-800">Al corriente</Badge>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2 text-sm">
                <div><p className="text-xs text-muted-foreground">Facturado</p><p className="font-medium">{eur(c.facturado)}</p></div>
                <div><p className="text-xs text-muted-foreground">Cobrado</p><p className="font-medium text-green-700">{eur(c.cobrado)}</p></div>
                <div><p className="text-xs text-muted-foreground">Pendiente</p><p className="font-medium text-orange-600">{eur(c.pendiente)}</p></div>
                <div><p className="text-xs text-muted-foreground">Vencido</p><p className="font-medium text-red-600">{eur(c.vencido)}</p></div>
              </div>

              <Button variant="ghost" size="sm" className="w-full" onClick={() => alternar(c.key)}>
                {abierto ? <ChevronUp className="mr-2 h-4 w-4" /> : <ChevronDown className="mr-2 h-4 w-4" />}
                {abierto ? "Ocultar facturas" : "Ver facturas"}
              </Button>

              {abierto && (
                <div className="divide-y rounded-md border">
                  {[...c.facturas]
                    .sort((a: FacturaCliente, b: FacturaCliente) => (b.fecha_emision || "").localeCompare(a.fecha_emision || ""))
                    .map((f: FacturaCliente) => (
                      <div key={f.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium">{f.numero_factura}</p>
                          <p className="text-xs text-muted-foreground">Emitida {fecha(f.fecha_emision)} · Vence {fecha(f.fecha_vencimiento)}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge className={estadoColor[f.estado] || estadoColor.pendiente}>{estadoLabel[f.estado] || f.estado}</Badge>
                          <span className="font-semibold">{eur(Number(f.total) || 0)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

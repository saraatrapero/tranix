"use client"
import { logger } from "@/lib/logger"

import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Eye, Download, Send, Edit, Trash2, Search } from "lucide-react"
import { useState, useEffect } from "react"
import { toast } from "sonner"
import { getFacturas } from "@/app/actions/facturacion-actions"
import { AgrupadoPorCliente, claveCliente } from "@/components/ui/agrupado-por-cliente"
import { etiquetaIva, tipoDesdeImportes } from "@/lib/iva"

const statusColors = {
  pendiente: "bg-orange-100 text-orange-800",
  pagada: "bg-green-100 text-green-800",
  vencida: "bg-red-100 text-red-800",
  cancelada: "bg-gray-100 text-gray-800",
}

const statusLabels = {
  pendiente: "Pendiente",
  pagada: "Pagada",
  vencida: "Vencida",
  cancelada: "Cancelada",
}

interface Factura {
  id: string
  numero_factura: string
  cliente_id: string
  fecha_emision: string
  fecha_vencimiento: string
  subtotal: number
  iva: number
  total: number
  estado: string
  cliente?: {
    nombre: string
    apellidos: string
    empresa: string
    email: string
    nif: string
  }
}

export function FacturasList() {
  const [searchTerm, setSearchTerm] = useState("")
  const [visibles, setVisibles] = useState(30)
  const [facturas, setFacturas] = useState<Factura[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    cargarFacturas()
  }, [])

  const cargarFacturas = async () => {
    setLoading(true)
    const resultado = await getFacturas()
    if (resultado.success && resultado.data) {
      setFacturas(resultado.data)
      logger.log("[FacturasList] Facturas cargadas:", resultado.data.length)
    } else {
      console.error("[FacturasList] Error cargando facturas:", resultado.error)
    }
    setLoading(false)
  }

  const handleDescargarPDF = (id: string) => {
    logger.log("Descargando PDF de factura:", id)
    window.open(`/api/facturas/${id}/pdf`, "_blank")
  }

  const handleEnviarEmail = async (factura: Factura, cliente: string) => {
    const sugerido = (factura.cliente as any)?.email || ""
    const destino = window.prompt(`Enviar la factura ${factura.numero_factura} a (email):`, sugerido)
    if (!destino) return
    const t = toast.loading(`Enviando factura a ${destino}...`)
    try {
      const res = await fetch(`/api/facturas/${factura.id}/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: destino.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) toast.success(`Factura enviada a ${destino}`, { id: t })
      else toast.error(data.error || "No se pudo enviar la factura", { id: t })
    } catch {
      toast.error("No se pudo enviar la factura", { id: t })
    }
  }

  const facturasFiltradas = facturas.filter((factura) => {
    const search = searchTerm.toLowerCase()
    const nombreCliente = `${factura.cliente?.nombre || ""} ${factura.cliente?.apellidos || ""}`.toLowerCase()
    const empresa = (factura.cliente?.empresa || "").toLowerCase()
    const numero = (factura.numero_factura || "").toLowerCase()
    
    return numero.includes(search) || nombreCliente.includes(search) || empresa.includes(search)
  })

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <p className="text-muted-foreground">Cargando facturas...</p>
      </div>
    )
  }

  if (facturas.length === 0) {
    return (
      <div className="flex items-center justify-center p-8">
        <p className="text-muted-foreground">No hay facturas registradas</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Buscar por número de factura, cliente..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setVisibles(30)
            }}
            className="pl-10"
          />
        </div>
        <Input type="date" className="w-48" placeholder="Fecha desde" />
        <Input type="date" className="w-48" placeholder="Fecha hasta" />
      </div>

      <div className="space-y-4">
        <AgrupadoPorCliente
          items={facturasFiltradas}
          etiqueta="facturas"
          abrirTodo={!!searchTerm.trim()}
          getCliente={(f: any) =>
            claveCliente(f.cliente_id || f.cliente?.id, `${f.cliente?.nombre || ""} ${f.cliente?.apellidos || ""}`.trim(), f.cliente?.empresa)
          }
          getFecha={(f: any) => f.updated_at || f.created_at || f.fecha_emision || ""}
          getTotal={(f: any) => Number(f.total) || 0}
          renderItem={(factura: any) => {
          const nombreCompleto = `${factura.cliente?.nombre || ""} ${factura.cliente?.apellidos || ""}`.trim()
          const pendiente = factura.total // Por ahora asumimos que todo está pendiente
          const pagado = 0

          return (
            <Card key={factura.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-semibold text-lg">{factura.numero_factura}</h3>
                      <Badge className={statusColors[factura.estado as keyof typeof statusColors] || statusColors.pendiente}>
                        {statusLabels[factura.estado as keyof typeof statusLabels] || factura.estado}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {nombreCompleto} {factura.cliente?.empresa && `• ${factura.cliente.empresa}`}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">NIF: {factura.cliente?.nif || "N/A"}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem>
                        <Eye className="mr-2 h-4 w-4" />
                        Ver detalles
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleDescargarPDF(factura.id)}>
                        <Download className="mr-2 h-4 w-4" />
                        Descargar PDF
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleEnviarEmail(factura, nombreCompleto)}>
                        <Send className="mr-2 h-4 w-4" />
                        Enviar por email
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <Edit className="mr-2 h-4 w-4" />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Anular
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4 p-4 bg-muted/50 rounded-lg">
                  <div>
                    <p className="text-xs text-muted-foreground">Fecha Emisión</p>
                    <p className="text-sm font-medium">{new Date(factura.fecha_emision).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Vencimiento</p>
                    <p className="text-sm font-medium">{new Date(factura.fecha_vencimiento).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Subtotal</p>
                    <p className="text-sm font-medium">€{factura.subtotal.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{etiquetaIva(Number((factura as any).tipo_iva ?? tipoDesdeImportes(Number(factura.subtotal), Number(factura.iva))))}</p>
                    <p className="text-sm font-medium">€{factura.iva.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Total</p>
                    <p className="text-lg font-bold text-primary">€{factura.total.toFixed(2)}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t">
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-green-600 font-medium">Pagado: €{pagado.toFixed(2)}</span>
                    <span className="text-red-600 font-medium">Pendiente: €{pendiente.toFixed(2)}</span>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleDescargarPDF(factura.id)}>
                      <Download className="w-4 h-4 mr-2" />
                      Descargar
                    </Button>
                    <Button size="sm" onClick={() => handleEnviarEmail(factura, nombreCompleto)}>
                      <Send className="w-4 h-4 mr-2" />
                      Enviar
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        }}
        />
      </div>
    </div>
  )
}

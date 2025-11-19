"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { ChevronDown, ChevronRight, MoreHorizontal, Eye, Download, Ligature as Signature, Plus, Minus } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

interface Subalbaran {
  id: string
  numero_albaran: string
  tipo: string
  tipo_servicio: string
  fecha_entrega: string | null
  estado: string
  firma_cliente: string | null
  numero_limpieza?: number
  observaciones?: string | null
}

// Mapeo de iconos y textos para cada tipo de servicio
const servicioInfo: Record<string, { icon: string; label: string; color: string }> = {
  limpieza: { icon: "🧹", label: "Limpieza", color: "bg-blue-50 text-blue-700 border-blue-200" },
  transporte_ida: { icon: "🚚", label: "Transporte Ida", color: "bg-purple-50 text-purple-700 border-purple-200" },
  transporte_vuelta: { icon: "🚚", label: "Transporte Vuelta", color: "bg-purple-50 text-purple-700 border-purple-200" },
  montaje: { icon: "🔧", label: "Montaje", color: "bg-green-50 text-green-700 border-green-200" },
  desmontaje: { icon: "🔧", label: "Desmontaje", color: "bg-orange-50 text-orange-700 border-orange-200" },
  personal: { icon: "👷", label: "Personal", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  seguro: { icon: "🛡️", label: "Seguro", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
}

interface AlbaranConSubalbaranesProps {
  albaran: any
  onExpand?: (id: string) => void
  isExpanded?: boolean
  onSignSubalbaran?: (subalbaran: Subalbaran) => void
  onViewSubalbaranDetails?: (subalbaranId: string) => void
  children: React.ReactNode
}

const statusColors: { [key: string]: "default" | "secondary" | "destructive" | "outline" } = {
  entregado: "default",
  pendiente: "secondary",
  cancelado: "destructive",
  borrador: "outline",
}

const statusLabels: { [key: string]: string } = {
  entregado: "Entregado",
  pendiente: "Pendiente",
  cancelado: "Cancelado",
  borrador: "Borrador",
}

export function AlbaranConSubalbaranes({
  albaran,
  onExpand,
  isExpanded = false,
  onSignSubalbaran,
  onViewSubalbaranDetails,
  children,
}: AlbaranConSubalbaranesProps) {
  const [expanded, setExpanded] = useState(false)

  const toggleExpand = () => {
    const newExpanded = !expanded
    setExpanded(newExpanded)
    if (onExpand) {
      onExpand(albaran.id)
    }
  }

  const handleSignSubalbaran = (subalbaran: Subalbaran) => {
    if (onSignSubalbaran) {
      onSignSubalbaran(subalbaran)
    }
  }

  const handleViewDetails = (subalbaranId: string) => {
    if (onViewSubalbaranDetails) {
      onViewSubalbaranDetails(subalbaranId)
    }
  }

  const subalbaranes: Subalbaran[] = albaran.subalbaranes || []
  const hasSubalbaranes = subalbaranes.length > 0

  return (
    <div className="space-y-2">
      {/* Albarán principal - Estilo agrupado */}
      <Card className="border-2 border-primary/20 hover:border-primary/40 transition-colors">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {hasSubalbaranes && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 hover:bg-primary/10"
                  onClick={toggleExpand}
                >
                  {expanded ? (
                    <Minus className="h-4 w-4 text-primary" />
                  ) : (
                    <Plus className="h-4 w-4 text-primary" />
                  )}
                </Button>
              )}
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-primary">
                  ALBARAN {albaran.numero_albaran}
                </span>
                {hasSubalbaranes && (
                  <Badge variant="secondary" className="text-xs">
                    {subalbaranes.length} servicios
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Información del cliente */}
              <div className="text-sm text-muted-foreground">
                <div className="font-medium text-foreground">{albaran.cliente?.nombre}</div>
                <div className="text-xs">{albaran.fecha_entrega ? new Date(albaran.fecha_entrega).toLocaleDateString('es-ES') : "Sin fecha"}</div>
              </div>

              {/* Estado del albarán */}
              {(() => {
                const totalSub = subalbaranes.length
                const firmadosSub = subalbaranes.filter((s: any) => s.firma_cliente).length

                if (totalSub === 0) {
                  return (
                    <Badge variant={statusColors[albaran.estado] || "outline"}>
                      {statusLabels[albaran.estado] || albaran.estado}
                    </Badge>
                  )
                }

                const porcentaje = Math.round((firmadosSub / totalSub) * 100)
                let badgeClass = ""
                let label = ""
                if (firmadosSub === 0) {
                  badgeClass = "bg-red-500 text-white hover:bg-red-600"
                  label = "Pendiente"
                } else if (firmadosSub < totalSub) {
                  badgeClass = "bg-yellow-500 text-white hover:bg-yellow-600"
                  label = `Parcial (${porcentaje}%)`
                } else {
                  badgeClass = "bg-green-500 text-white hover:bg-green-600"
                  label = "Completado"
                }

                return (
                  <div className="flex flex-col items-end gap-1">
                    <Badge className={badgeClass}>
                      {label}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {firmadosSub}/{totalSub} servicios
                    </span>
                  </div>
                )
              })()}

              {/* Menú de acciones */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleViewDetails(albaran.id)}>
                    <Eye className="mr-2 h-4 w-4" />
                    Ver Detalles
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a
                      href={`/api/albaranes/${albaran.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Ver PDF
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Subalbaranes expandidos */}
      {expanded && hasSubalbaranes && (
        <div className="ml-8 space-y-2">
          <div className="text-sm font-medium text-muted-foreground mb-3">
            Servicios incluidos en este albarán:
          </div>

          {subalbaranes.map((sub, index) => {
            const info = servicioInfo[sub.tipo_servicio] || {
              icon: "📋",
              label: sub.tipo_servicio || "Servicio",
              color: "bg-gray-50 text-gray-700 border-gray-200"
            }

            return (
              <Card key={sub.id} className="border-l-4 border-l-primary/50 bg-muted/20">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-muted-foreground">
                        └─ {sub.numero_albaran}
                      </span>
                      <Badge variant="outline" className={`text-xs ${info.color}`}>
                        {info.icon} {info.label}
                      </Badge>
                      {sub.numero_limpieza && (
                        <Badge variant="outline" className="text-xs bg-blue-50 border-blue-200">
                          #{sub.numero_limpieza}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <Badge variant={statusColors[sub.estado] || "outline"} className="text-xs">
                        {statusLabels[sub.estado] || sub.estado}
                      </Badge>

                      <Badge
                        variant={sub.firma_cliente ? "default" : "secondary"}
                        className={
                          sub.firma_cliente
                            ? "bg-green-500 hover:bg-green-600 text-xs"
                            : "bg-red-500 hover:bg-red-600 text-xs"
                        }
                      >
                        {sub.firma_cliente ? "✓ Firmado" : "Pendiente"}
                      </Badge>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-6 w-6 p-0">
                            <MoreHorizontal className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleViewDetails(sub.id)}>
                            <Eye className="mr-2 h-3 w-3" />
                            Ver Detalles
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <a
                              href={`/api/albaranes/${sub.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Download className="mr-2 h-3 w-3" />
                              Ver PDF
                            </a>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleSignSubalbaran(sub)}
                            disabled={!!sub.firma_cliente}
                          >
                            <Signature className="mr-2 h-3 w-3" />
                            {sub.firma_cliente ? "Firmado ✓" : `Firmar ${info.label}`}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  {sub.observaciones && (
                    <div className="mt-2 text-xs text-muted-foreground">
                      {sub.observaciones}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

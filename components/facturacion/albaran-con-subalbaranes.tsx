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
import { ChevronDown, ChevronRight, MoreHorizontal, Eye, Download, Ligature as Signature } from "lucide-react"

interface Subalbaran {
  id: string
  numero_albaran: string
  tipo: string
  fecha_entrega: string | null
  estado: string
  firma_cliente: string | null
  numero_limpieza?: number
  observaciones?: string | null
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
    <>
      {/* Fila principal del albarán */}
      <tr className="hover:bg-muted/50 transition-colors">
        <td className="px-6 py-4 whitespace-nowrap">
          {hasSubalbaranes && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 mr-2"
              onClick={toggleExpand}
            >
              {expanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </Button>
          )}
        </td>
        {children}
      </tr>

      {/* Subalbaranes (hijos) */}
      {expanded && hasSubalbaranes && (
        <>
          {subalbaranes.map((sub, index) => (
            <tr
              key={sub.id}
              className="bg-muted/20 hover:bg-muted/30 transition-colors border-l-4 border-primary/30"
            >
              <td className="px-6 py-3 whitespace-nowrap">
                <div className="ml-8 flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">└─</span>
                </div>
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-muted-foreground">
                    {sub.numero_albaran}
                  </span>
                  {sub.numero_limpieza && (
                    <Badge variant="outline" className="text-xs bg-blue-50 border-blue-200">
                      Limpieza #{sub.numero_limpieza}
                    </Badge>
                  )}
                </div>
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                <Badge
                  variant="outline"
                  className="text-xs bg-purple-50 text-purple-700 border-purple-200"
                >
                  🧹 Limpieza
                </Badge>
              </td>
              <td className="px-6 py-3 whitespace-nowrap text-sm text-muted-foreground">
                {/* Cliente (heredado del padre) */}
                <span className="text-xs">↑ Mismo cliente</span>
              </td>
              <td className="px-6 py-3 whitespace-nowrap text-sm text-muted-foreground">
                {sub.fecha_entrega || "Sin fecha"}
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                <Badge variant={statusColors[sub.estado] || "outline"} className="text-xs">
                  {statusLabels[sub.estado] || sub.estado}
                </Badge>
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                <Badge
                  variant={sub.firma_cliente ? "default" : "secondary"}
                  className={
                    sub.firma_cliente
                      ? "bg-green-500 hover:bg-green-600 text-xs"
                      : "bg-red-500 hover:bg-red-600 text-xs"
                  }
                >
                  {sub.firma_cliente ? "Firmado" : "Pendiente"}
                </Badge>
              </td>
              <td className="px-6 py-3 text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-7 w-7 p-0">
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleViewDetails(sub.id)}>
                      <Eye className="mr-2 h-3.5 w-3.5" />
                      Ver Detalles
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a 
                        href={`/api/albaranes/${sub.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Download className="mr-2 h-3.5 w-3.5" />
                        Ver PDF
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem 
                      onClick={() => handleSignSubalbaran(sub)} 
                      disabled={!!sub.firma_cliente}
                    >
                      <Signature className="mr-2 h-3.5 w-3.5" />
                      {sub.firma_cliente ? "Firmado ✓" : "Firmar Limpieza"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          ))}
        </>
      )}
    </>
  )
}

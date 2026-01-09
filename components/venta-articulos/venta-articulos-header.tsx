"use client"

import { Button } from "@/components/ui/button"
import { Download, TrendingUp, ShoppingCart, Trash2 } from "lucide-react"

interface VentaArticulosHeaderProps {
  onExportar?: () => void
}

export function VentaArticulosHeader({ onExportar }: VentaArticulosHeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Venta y Baja de Artículos</h1>
        <p className="text-muted-foreground mt-1">
          Gestiona ventas y bajas de artículos con control de stock, amortización e integración contable
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={onExportar}>
          <Download className="w-4 h-4 mr-2" />
          Exportar Informe
        </Button>
      </div>
    </div>
  )
}

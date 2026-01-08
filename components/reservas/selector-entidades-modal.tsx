"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Package, CheckCircle2, Circle, AlertCircle } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { formatCurrency } from "@/lib/utils"

interface Entidad {
  id: string
  codigo_unico: string
  estado: string
  ubicacion?: string
  notas?: string
}

interface SelectorEntidadesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  articulo: {
    id: string
    nombre: string
    codigo: string
    precio_por_dia?: number
    precios?: any
  }
  entidades: Entidad[]
  cantidadSolicitada: number
  onConfirmar: (entidadesSeleccionadas: string[], tipoFacturacion?: string) => void
}

export function SelectorEntidadesModal({
  open,
  onOpenChange,
  articulo,
  entidades,
  cantidadSolicitada,
  onConfirmar,
}: SelectorEntidadesModalProps) {
  const [entidadesSeleccionadas, setEntidadesSeleccionadas] = useState<Set<string>>(new Set())
  const [tipoFacturacionSeleccionado, setTipoFacturacionSeleccionado] = useState<string>("")

  // Parsear precios del artículo
  const getPreciosActivos = () => {
    let precios = articulo.precios
    if (typeof precios === 'string') {
      try { precios = JSON.parse(precios) } catch (e) { precios = {} }
    }
    if (!precios) return []
    return Object.entries(precios).filter(
      ([_, config]: any) => config.activo && config.valor > 0
    )
  }

  const preciosActivos = getPreciosActivos()

  // Reset cuando cambia el artículo o se abre el modal
  useEffect(() => {
    if (open) {
      setEntidadesSeleccionadas(new Set())
      // Seleccionar el primer precio activo por defecto
      if (preciosActivos.length > 0) {
        setTipoFacturacionSeleccionado(preciosActivos[0][0])
      } else {
        setTipoFacturacionSeleccionado("dia")
      }
    }
  }, [open, articulo.id])

  const toggleEntidad = (entidadId: string) => {
    const nuevasSeleccionadas = new Set(entidadesSeleccionadas)
    if (nuevasSeleccionadas.has(entidadId)) {
      nuevasSeleccionadas.delete(entidadId)
    } else {
      // Solo permitir seleccionar hasta la cantidad solicitada
      if (nuevasSeleccionadas.size < cantidadSolicitada) {
        nuevasSeleccionadas.add(entidadId)
      }
    }
    setEntidadesSeleccionadas(nuevasSeleccionadas)
  }

  const seleccionarAutomaticamente = () => {
    const disponibles = entidades.filter(e => e.estado === "disponible")
    const nuevasSeleccionadas = new Set<string>()
    for (let i = 0; i < Math.min(cantidadSolicitada, disponibles.length); i++) {
      nuevasSeleccionadas.add(disponibles[i].id)
    }
    setEntidadesSeleccionadas(nuevasSeleccionadas)
  }

  const handleConfirmar = () => {
    onConfirmar(Array.from(entidadesSeleccionadas), tipoFacturacionSeleccionado)
    onOpenChange(false)
  }

  const entidadesDisponibles = entidades.filter(e => e.estado === "disponible").length
  const seleccionCompleta = entidadesSeleccionadas.size === cantidadSolicitada

  const etiquetasPrecios: Record<string, string> = {
    metro: 'Por metro',
    hora: 'Por hora',
    dia: 'Por día',
    diaCalendario: 'Por día calendario',
    noche: 'Por noche',
    evento: 'Por evento',
    mes: 'Por mes',
    finSemana: 'Por fin de semana'
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            Seleccionar Entidades - {articulo.nombre}
          </DialogTitle>
          <DialogDescription>
            Selecciona {cantidadSolicitada} entidad(es) específica(s) de este artículo para la reserva.
            <br />
            Código del artículo: <span className="font-mono font-medium">{articulo.codigo}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Selector de tipo de facturación si hay múltiples opciones */}
          {preciosActivos.length > 1 && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-2">
              <Label className="text-sm font-medium text-blue-900">Tipo de facturación</Label>
              <Select
                value={tipoFacturacionSeleccionado}
                onValueChange={setTipoFacturacionSeleccionado}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Seleccionar tipo de precio" />
                </SelectTrigger>
                <SelectContent>
                  {preciosActivos.map(([tipo, config]: any) => (
                    <SelectItem key={tipo} value={tipo}>
                      {etiquetasPrecios[tipo] || tipo} - {formatCurrency(config.valor)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-blue-700">
                {tipoFacturacionSeleccionado === 'dia' && "Se multiplicará por los días de alquiler"}
                {tipoFacturacionSeleccionado === 'evento' && "Precio fijo por todo el evento"}
                {tipoFacturacionSeleccionado === 'finSemana' && "Se multiplicará por los fines de semana"}
                {tipoFacturacionSeleccionado === 'hora' && "Se multiplicará por las horas de uso"}
                {tipoFacturacionSeleccionado === 'mes' && "Se multiplicará por los meses de alquiler"}
              </p>
            </div>
          )}

          {/* Mostrar precio único si solo hay uno */}
          {preciosActivos.length === 1 && (
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm">
                <span className="font-medium">Precio: </span>
                {formatCurrency((preciosActivos[0][1] as any).valor)} {etiquetasPrecios[preciosActivos[0][0]] || preciosActivos[0][0]}
              </p>
            </div>
          )}
          {/* Resumen y acciones rápidas */}
          <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {entidadesSeleccionadas.size} de {cantidadSolicitada} seleccionadas
              </p>
              <p className="text-xs text-muted-foreground">
                {entidadesDisponibles} entidades disponibles en total
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={seleccionarAutomaticamente}
              disabled={entidadesDisponibles < cantidadSolicitada}
            >
              Selección automática
            </Button>
          </div>

          {entidadesDisponibles < cantidadSolicitada && (
            <div className="flex items-center gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800">
              <AlertCircle className="w-4 h-4" />
              <p className="text-sm">
                Solo hay {entidadesDisponibles} entidades disponibles, pero se solicitaron {cantidadSolicitada}
              </p>
            </div>
          )}

          <Separator />

          {/* Lista de entidades */}
          <ScrollArea className="h-[400px] pr-4">
            <div className="space-y-2">
              {entidades.map((entidad) => {
                const estaSeleccionada = entidadesSeleccionadas.has(entidad.id)
                const estaDisponible = entidad.estado === "disponible"
                const puedeSeleccionar = estaDisponible && (estaSeleccionada || entidadesSeleccionadas.size < cantidadSolicitada)

                return (
                  <div
                    key={entidad.id}
                    className={`flex items-center gap-3 p-3 border rounded-lg transition-colors ${
                      estaSeleccionada
                        ? "border-primary bg-primary/5"
                        : estaDisponible
                          ? "hover:bg-muted cursor-pointer"
                          : "bg-muted/50 cursor-not-allowed opacity-60"
                    }`}
                    onClick={() => puedeSeleccionar && toggleEntidad(entidad.id)}
                  >
                    <Checkbox
                      checked={estaSeleccionada}
                      disabled={!puedeSeleccionar}
                      onCheckedChange={() => puedeSeleccionar && toggleEntidad(entidad.id)}
                    />

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-mono font-medium text-sm">{entidad.codigo_unico}</p>
                        <Badge
                          variant={estaDisponible ? "outline" : "destructive"}
                          className="text-xs"
                        >
                          {entidad.estado}
                        </Badge>
                      </div>
                      {entidad.ubicacion && (
                        <p className="text-xs text-muted-foreground mt-1">
                          📍 {entidad.ubicacion}
                        </p>
                      )}
                      {entidad.notas && (
                        <p className="text-xs text-muted-foreground mt-1">
                          💬 {entidad.notas}
                        </p>
                      )}
                    </div>

                    {estaSeleccionada ? (
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                    ) : (
                      <Circle className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                )
              })}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleConfirmar}
            disabled={!seleccionCompleta}
          >
            {seleccionCompleta ? (
              <>
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Confirmar Selección
              </>
            ) : (
              `Selecciona ${cantidadSolicitada - entidadesSeleccionadas.size} más`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

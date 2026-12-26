"use client"
import { logger } from "@/lib/logger"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CheckCircle2, XCircle, AlertTriangle, Package } from "lucide-react"
import { verificarDisponibilidad } from "@/app/actions/stock-actions"

interface VerificadorStockProps {
  articuloId: string
  articuloNombre: string
  cantidadSolicitada: number
  fechaInicio: string
  fechaFin: string
  onDisponibilidadChange?: (disponible: boolean) => void
}

export function VerificadorStock({
  articuloId,
  articuloNombre,
  cantidadSolicitada,
  fechaInicio,
  fechaFin,
  onDisponibilidadChange,
}: VerificadorStockProps) {
  const [verificando, setVerificando] = useState(false)
  const [resultado, setResultado] = useState<any>(null)

  useEffect(() => {
    if (articuloId && cantidadSolicitada > 0 && fechaInicio && fechaFin) {
      verificarStock()
    }
  }, [articuloId, cantidadSolicitada, fechaInicio, fechaFin])

  const verificarStock = async () => {
    setVerificando(true)
    logger.log("[VerificadorStock] Verificando:", {
      articuloId,
      articuloNombre,
      cantidadSolicitada,
      fechaInicio,
      fechaFin
    })
    
    const res = await verificarDisponibilidad({
      articulo_id: articuloId,
      cantidad_solicitada: cantidadSolicitada,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
    })
    
    logger.log("[VerificadorStock] Resultado:", res)
    setResultado(res)
    setVerificando(false)

    if (onDisponibilidadChange) {
      logger.log("[VerificadorStock] Notificando disponibilidad:", res.hayDisponibilidad)
      onDisponibilidadChange(res.hayDisponibilidad || false)
    }
  }

  if (!fechaInicio || !fechaFin) {
    return null
  }

  if (verificando) {
    return (
      <Alert>
        <Package className="h-4 w-4" />
        <AlertDescription>Verificando disponibilidad...</AlertDescription>
      </Alert>
    )
  }

  if (!resultado) {
    return null
  }

  if (!resultado.success) {
    return (
      <Alert variant="destructive">
        <XCircle className="h-4 w-4" />
        <AlertDescription>Error al verificar disponibilidad: {resultado.error}</AlertDescription>
      </Alert>
    )
  }

  if (resultado.hayDisponibilidad) {
    return (
      <Alert className="border-green-500 bg-green-50">
        <CheckCircle2 className="h-4 w-4 text-green-600" />
        <AlertDescription className="text-green-800">
          ✅ <strong>{articuloNombre}</strong>: {resultado.disponible} de {resultado.total}{" "}
          unidades disponibles para estas fechas
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert variant="destructive">
      <XCircle className="h-4 w-4" />
      <AlertDescription>
        ❌ <strong>{articuloNombre}</strong>: Solo hay {resultado.disponible} unidades
        disponibles, pero se solicitaron {resultado.solicitado}
      </AlertDescription>
    </Alert>
  )
}

/**
 * Componente para mostrar verificación de múltiples artículos
 */
interface VerificadorStockMultipleProps {
  items: Array<{
    articulo_id: string
    articulo_nombre: string
    cantidad: number
  }>
  fechaInicio: string
  fechaFin: string
  onDisponibilidadChange?: (todosDisponibles: boolean) => void
}

export function VerificadorStockMultiple({
  items,
  fechaInicio,
  fechaFin,
  onDisponibilidadChange,
}: VerificadorStockMultipleProps) {
  const [disponibilidades, setDisponibilidades] = useState<{ [key: string]: boolean }>({})

  useEffect(() => {
    // Verificar si todos los artículos están disponibles
    // Solo considera disponible si TODOS tienen disponibilidad === true
    const todosDisponibles = items.length > 0 && items.every(item => disponibilidades[item.articulo_id] === true)
    logger.log("[VerificadorStockMultiple] Disponibilidades:", disponibilidades, "Todos disponibles:", todosDisponibles)
    
    if (onDisponibilidadChange) {
      onDisponibilidadChange(todosDisponibles)
    }
  }, [disponibilidades, items, onDisponibilidadChange])

  const handleDisponibilidadChange = (articuloId: string, disponible: boolean) => {
    logger.log("[VerificadorStockMultiple] Artículo", articuloId, "disponible:", disponible)
    setDisponibilidades(prev => ({
      ...prev,
      [articuloId]: disponible
    }))
  }

  if (!items || items.length === 0) {
    return null
  }

  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <VerificadorStock
          key={`${item.articulo_id}-${i}`}
          articuloId={item.articulo_id}
          articuloNombre={item.articulo_nombre}
          cantidadSolicitada={item.cantidad}
          fechaInicio={fechaInicio}
          fechaFin={fechaFin}
          onDisponibilidadChange={(disponible) => handleDisponibilidadChange(item.articulo_id, disponible)}
        />
      ))}
    </div>
  )
}

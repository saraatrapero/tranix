"use client"
import { logger } from "@/lib/logger"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { 
  ArrowLeft, 
  Calendar, 
  User, 
  MapPin, 
  Phone, 
  Mail, 
  Package,
  FileText,
  Clock,
  AlertCircle,
  CheckCircle2,
  XCircle
} from "lucide-react"
import { getReservaById } from "@/app/actions/reservas-actions"
import { importeLinea, periodo } from "@/lib/importes"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ExtrasReservaManager } from "@/components/reservas/extras-reserva-manager"
import { formatCurrency } from "@/lib/utils"
import { EnviarCodigoFirma } from "@/components/firma/enviar-codigo-firma"

interface ReservaDetallesProps {
  reservaId: string
}

export function ReservaDetalles({ reservaId }: ReservaDetallesProps) {
  const router = useRouter()
  const [reserva, setReserva] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    cargarReserva()
  }, [reservaId])

  const cargarReserva = async () => {
    setLoading(true)
    setError(null)
    try {
      const resultado = await getReservaById(reservaId)
      if (resultado.success && resultado.data) {
        setReserva(resultado.data)
      } else {
        setError(resultado.error || "Error al cargar la reserva")
      }
    } catch (err: any) {
      console.error("[ReservaDetalles] Error:", err)
      setError(err.message || "Error inesperado")
    } finally {
      setLoading(false)
    }
  }

  const getEstadoBadge = (estado: string) => {
    const estados: Record<string, { variant: any; icon: any; label: string }> = {
      pendiente: { 
        variant: "secondary" as const, 
        icon: Clock, 
        label: "Pendiente" 
      },
      confirmada: { 
        variant: "default" as const, 
        icon: CheckCircle2, 
        label: "Confirmada" 
      },
      cancelada: { 
        variant: "destructive" as const, 
        icon: XCircle, 
        label: "Cancelada" 
      },
    }
    
    const config = estados[estado] || estados.pendiente
    const Icon = config.icon

    return (
      <Badge variant={config.variant} className="gap-1">
        <Icon className="h-3 w-3" />
        {config.label}
      </Badge>
    )
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </div>
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            Cargando detalles de la reserva...
          </CardContent>
        </Card>
      </div>
    )
  }

  if (error || !reserva) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </div>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {error || "No se pudo cargar la reserva"}
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  const calcularTotal = () => {
    // Si la reserva ya tiene total calculado del servidor, usarlo (ya incluye IVA)
    if (reserva.total && reserva.total > 0) {
      logger.log("[ReservaDetalles] Usando total del servidor:", reserva.total)
      return reserva.total
    }

    // Fallback: calcular manualmente (solo si no hay total del servidor)
    logger.log("[ReservaDetalles] Calculando total manualmente")
    if (!reserva.items || reserva.items.length === 0) {
      logger.log("[ReservaDetalles] No hay items")
      return 0
    }

    // Calcular días entre fecha inicio y fin
    const dias = Math.ceil(
      (new Date(reserva.fecha_fin).getTime() - new Date(reserva.fecha_inicio).getTime()) / (1000 * 60 * 60 * 24)
    )
    logger.log("[ReservaDetalles] Días calculados:", dias)

    // Multiplicar por días ya que el precio_unitario es precio por día (SIN IVA)
    const totalItems = reserva.items.reduce((sum: number, item: any) => {
      const itemTotal = importeLinea(item, reserva.fecha_inicio, reserva.fecha_fin)
      logger.log(`[ReservaDetalles] Item ${item.articulo_nombre}: ${item.cantidad} x ${item.precio_unitario} x ${dias} = ${itemTotal}`)
      return sum + itemTotal
    }, 0)
    logger.log("[ReservaDetalles] Total items (sin IVA):", totalItems)

    // Sumar extras si existen (ya incluyen IVA en subtotal)
    const totalExtras = (reserva.extras || []).reduce((sum: number, extra: any) => {
      logger.log(`[ReservaDetalles] Extra ${extra.nombre}: ${extra.subtotal || 0}`)
      return sum + (extra.subtotal || 0)
    }, 0)
    logger.log("[ReservaDetalles] Total extras:", totalExtras)

    const subtotalSinIVA = totalItems
    logger.log("[ReservaDetalles] Subtotal sin IVA:", subtotalSinIVA)

    const totalConIVA = subtotalSinIVA * 1.21 // IVA 21%
    logger.log("[ReservaDetalles] Total con IVA:", totalConIVA)

    const totalFinal = totalConIVA + totalExtras
    logger.log("[ReservaDetalles] Total final:", totalFinal)

    return totalFinal
  }

  const calcularDias = () => {
    if (!reserva.fecha_inicio || !reserva.fecha_fin) return 0
    return Math.ceil(
      (new Date(reserva.fecha_fin).getTime() - new Date(reserva.fecha_inicio).getTime()) / (1000 * 60 * 60 * 24)
    )
  }

  const formatearFecha = (fecha: string) => {
    if (!fecha) return "-"
    return new Date(fecha).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Reserva #{reserva.numero_reserva}</h1>
            {reserva.nombre_evento && (
              <p className="text-lg font-semibold text-primary">{reserva.nombre_evento}</p>
            )}
            <p className="text-muted-foreground">
              Creada el {formatearFecha(reserva.created_at)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {getEstadoBadge(reserva.estado)}
          <Button 
            variant="default"
            onClick={() => router.push(`/reservas/${reservaId}/editar`)}
          >
            <FileText className="h-4 w-4 mr-2" />
            Editar
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Información del cliente */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Cliente
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="text-sm text-muted-foreground">Nombre</div>
              <div className="font-medium">{reserva.cliente_nombre || "-"}</div>
            </div>
            
            {reserva.cliente_empresa && (
              <div>
                <div className="text-sm text-muted-foreground">Empresa</div>
                <div className="font-medium">{reserva.cliente_empresa}</div>
              </div>
            )}
            
            {reserva.cliente_nif && (
              <div>
                <div className="text-sm text-muted-foreground">NIF</div>
                <div className="font-medium">{reserva.cliente_nif}</div>
              </div>
            )}
            
            <Separator />
            
            {reserva.cliente_email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <a 
                  href={`mailto:${reserva.cliente_email}`}
                  className="text-sm hover:underline"
                >
                  {reserva.cliente_email}
                </a>
              </div>
            )}
            
            {reserva.cliente_telefono && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <a 
                  href={`tel:${reserva.cliente_telefono}`}
                  className="text-sm hover:underline"
                >
                  {reserva.cliente_telefono}
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Información de fechas y ubicación */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Fechas y Ubicación
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="text-sm text-muted-foreground">Fecha de Inicio</div>
              <div className="font-medium">{formatearFecha(reserva.fecha_inicio)}</div>
            </div>
            
            <div>
              <div className="text-sm text-muted-foreground">Fecha de Fin</div>
              <div className="font-medium">{formatearFecha(reserva.fecha_fin)}</div>
            </div>
            
            <Separator />
            
            {reserva.direccion_entrega && (
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div className="text-sm">{reserva.direccion_entrega}</div>
              </div>
            )}
            
            {reserva.notas && (
              <>
                <Separator />
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Notas</div>
                  <div className="text-sm bg-muted p-2 rounded">{reserva.notas}</div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Resumen financiero */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Resumen
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="text-sm text-muted-foreground">Días de alquiler</div>
              <div className="font-medium">{calcularDias()} {calcularDias() === 1 ? 'día' : 'días'}</div>
            </div>
            
            <div>
              <div className="text-sm text-muted-foreground">Artículos</div>
              <div className="font-medium">
                {reserva.items?.length || 0} {reserva.items?.length === 1 ? 'artículo' : 'artículos'}
              </div>
            </div>
            
            <div>
              <div className="text-sm text-muted-foreground">Unidades totales</div>
              <div className="font-medium">
                {reserva.items?.reduce((sum: number, item: any) => sum + item.cantidad, 0) || 0}
              </div>
            </div>
            
            {/* Mostrar extras si existen */}
            {reserva.extras && reserva.extras.length > 0 && (
              <>
                <Separator />
                <div>
                  <div className="text-sm text-muted-foreground mb-2">Extras y servicios</div>
                  <div className="space-y-1">
                    {reserva.extras.map((extra: any, index: number) => (
                      <div key={index} className="flex justify-between text-sm">
                        <span>{extra.nombre}</span>
                        <span className="font-medium">{formatCurrency(extra.subtotal || 0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
            
            <Separator />
            
            <div>
              <div className="text-sm text-muted-foreground">Total</div>
              <div className="text-2xl font-bold">{formatCurrency(calcularTotal())}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Artículos de la reserva */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Artículos Reservados
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reserva.items && reserva.items.length > 0 ? (
            <div className="space-y-3">
              {reserva.items.map((item: any, index: number) => {
                const subtotalItem = importeLinea(item, reserva.fecha_inicio, reserva.fecha_fin)
                
                return (
                  <div 
                    key={index}
                    className="flex items-center justify-between p-3 bg-muted rounded-lg"
                  >
                    <div className="flex-1">
                      <div className="font-medium">{item.articulo_nombre}</div>
                      <div className="text-sm text-muted-foreground">
                        Código: {item.articulo_codigo}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">
                        {item.cantidad} x {formatCurrency(item.precio_unitario)} x {periodo(item.tipo_facturacion, reserva.fecha_inicio, reserva.fecha_fin).texto}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Subtotal: {formatCurrency(subtotalItem)}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No hay artículos en esta reserva
            </div>
          )}
        </CardContent>
      </Card>

      {/* Extras y servicios adicionales */}
      <ExtrasReservaManager
        reservaId={reservaId}
        fechaInicio={reserva.fecha_inicio}
        fechaFin={reserva.fecha_fin}
        onUpdate={cargarReserva}
      />

      {/* Firma del presupuesto: enlace + código de un solo uso por WhatsApp */}
      {reserva.firma_cliente || reserva.fecha_firma ? (
        <Card className="border-green-300">
          <CardHeader>
            <CardTitle>Presupuesto firmado</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-sm">
            <span>Firmado el {new Date(reserva.fecha_firma).toLocaleString("es-ES")}.</span>
            <a className="underline" href={`/api/reservas/${reservaId}/informe-firma-presupuesto`} target="_blank" rel="noopener noreferrer">
              Informe de firma (solo administradores)
            </a>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Firma del presupuesto</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">
              El cliente recibe por WhatsApp el enlace y un código de 6 cifras. Sin el código nadie puede ver ni firmar el presupuesto.
            </p>
            <EnviarCodigoFirma documento="presupuesto_reserva" refId={reservaId} />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

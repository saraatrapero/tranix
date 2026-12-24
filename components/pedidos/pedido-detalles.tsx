"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { 
  ArrowLeft, 
  Calendar, 
  MapPin, 
  Phone, 
  Mail, 
  Building2,
  Package,
  AlertCircle
} from "lucide-react"
import { getPedidos } from "@/app/actions/pedidos-actions"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ExtrasPedidoManager } from "@/components/pedidos/extras-pedido-manager"
import { FacturacionRecurrenteManager } from "@/components/pedidos/facturacion-recurrente-manager"
import { formatCurrency } from "@/lib/utils"
import { PresupuestoFirmado } from "@/components/pedidos/presupuesto-firmado"
import { etiquetaIva, tipoDesdeImportes } from "@/lib/iva"

const estadoColors = {
  pendiente: "bg-yellow-500",
  confirmado: "bg-blue-500",
  en_preparacion: "bg-purple-500",
  entregado: "bg-green-500",
  completado: "bg-gray-500",
  cancelado: "bg-red-500",
}

const estadoLabels = {
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  en_preparacion: "En Preparación",
  entregado: "Entregado",
  completado: "Completado",
  cancelado: "Cancelado",
}

interface PedidoDetallesProps {
  pedidoId: string
}

export function PedidoDetalles({ pedidoId }: PedidoDetallesProps) {
  const router = useRouter()
  const [pedido, setPedido] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    cargarPedido()
  }, [pedidoId])

  const cargarPedido = async () => {
    setLoading(true)
    setError(null)
    try {
      const resultado = await getPedidos({ id: pedidoId })
      if (resultado.success && resultado.data && resultado.data.length > 0) {
        setPedido(resultado.data[0])
      } else {
        setError(resultado.error || "Pedido no encontrado")
      }
    } catch (err: any) {
      console.error("[PedidoDetalles] Error:", err)
      setError(err.message || "Error inesperado")
    } finally {
      setLoading(false)
    }
  }

  const calcularDias = () => {
    if (!pedido?.fecha_inicio || !pedido?.fecha_fin) return 0
    return Math.ceil(
      (new Date(pedido.fecha_fin).getTime() - new Date(pedido.fecha_inicio).getTime()) / (1000 * 60 * 60 * 24)
    )
  }

  const calcularTotal = () => {
    let totalArticulos = 0
    
    if (!pedido?.articulos || pedido.articulos.length === 0) {
      totalArticulos = pedido?.total || 0
    } else {
      const dias = calcularDias()
      
      // Si no hay días (pedido sin alquiler), usar precio simple
      if (dias === 0) {
        totalArticulos = pedido.articulos.reduce((sum: number, art: any) => {
          return sum + (art.cantidad * art.precio_unitario)
        }, 0)
      } else {
        // Si hay días, multiplicar por días
        totalArticulos = pedido.articulos.reduce((sum: number, art: any) => {
          return sum + (art.cantidad * art.precio_unitario * dias)
        }, 0)
      }
    }
    
    // Sumar extras si existen
    const totalExtras = pedido?.extras_total || 0
    
    return totalArticulos + totalExtras
  }

  const formatearFecha = (fecha: string) => {
    if (!fecha) return "-"
    return new Date(fecha).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  if (loading) {
    return (
      <div className="container mx-auto py-6 space-y-6">
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            Cargando detalles del pedido...
          </CardContent>
        </Card>
      </div>
    )
  }

  if (error || !pedido) {
    return (
      <div className="container mx-auto py-6 space-y-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {error || "No se pudo cargar el pedido"}
          </AlertDescription>
        </Alert>
        <Button onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Volver
        </Button>
      </div>
    )
  }

  const dias = calcularDias()
  // Usar los totales del servidor en lugar de calcular cliente-side para consistencia
  const subtotal = pedido?.subtotal || 0
  const iva = pedido?.iva || 0
  const totalConDias = pedido?.total || 0

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Pedido {pedido.numero_pedido || pedido.numeroPedido}</h1>
            <p className="text-muted-foreground">Detalles completos del pedido</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => router.push(`/pedidos/${pedidoId}/editar`)}>
            Editar Pedido
          </Button>
          <Badge className={estadoColors[pedido.estado as keyof typeof estadoColors]}>
            {estadoLabels[pedido.estado as keyof typeof estadoLabels]}
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Información del Cliente */}
        <Card>
          <CardHeader>
            <CardTitle>Información del Cliente</CardTitle>
            <CardDescription>Datos de contacto y ubicación</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3">
              <Building2 className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium">{pedido.cliente_nombre || pedido.cliente}</p>
                {pedido.empresa && <p className="text-sm text-muted-foreground">{pedido.empresa}</p>}
              </div>
            </div>

            {pedido.email && (
              <div className="flex items-center gap-3">
                <Mail className="h-5 w-5 text-muted-foreground" />
                <p className="text-sm">{pedido.email}</p>
              </div>
            )}

            {pedido.telefono && (
              <div className="flex items-center gap-3">
                <Phone className="h-5 w-5 text-muted-foreground" />
                <p className="text-sm">{pedido.telefono}</p>
              </div>
            )}

            {(pedido.ubicacion || pedido.calle) && (
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div className="text-sm">
                  {pedido.ubicacion ? (
                    <p>{pedido.ubicacion}</p>
                  ) : (
                    <>
                      {pedido.calle && <p>{pedido.calle}</p>}
                      {(pedido.codigo_postal || pedido.ciudad) && (
                        <p className="text-muted-foreground">
                          {pedido.codigo_postal} {pedido.ciudad}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Información de Fechas */}
        <Card>
          <CardHeader>
            <CardTitle>Fechas del Servicio</CardTitle>
            <CardDescription>Programación de entrega y recogida</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Fecha de Pedido</p>
                <p className="text-sm text-muted-foreground">
                  {formatearFecha(pedido.fecha_pedido || pedido.fecha_desde)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-green-600" />
              <div>
                <p className="text-sm font-medium">Fecha de Entrega</p>
                <p className="text-sm text-muted-foreground">
                  {pedido.fecha_inicio ? formatearFecha(pedido.fecha_inicio) : 'No especificada'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-red-600" />
              <div>
                <p className="text-sm font-medium">Fecha de Recogida</p>
                <p className="text-sm text-muted-foreground">
                  {pedido.fecha_fin ? formatearFecha(pedido.fecha_fin) : 'No especificada'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Artículos del Pedido */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Artículos del Pedido
          </CardTitle>
          <CardDescription>Lista completa de artículos incluidos en este pedido</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {pedido.articulos && pedido.articulos.length > 0 ? (
              <>
                {dias > 0 && (
                  <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-lg mb-4">
                    <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                      📅 Alquiler por {dias} {dias === 1 ? 'día' : 'días'}
                    </p>
                  </div>
                )}
                
                {pedido.articulos.map((articulo: any, index: number) => {
                  const subtotalArticulo = dias > 0 
                    ? articulo.cantidad * articulo.precio_unitario * dias
                    : articulo.cantidad * articulo.precio_unitario
                  
                  return (
                    <div key={index}>
                      <div className="flex items-center justify-between py-3">
                        <div className="flex-1">
                          <p className="font-medium">{articulo.nombre || articulo.articulo_nombre}</p>
                          <p className="text-sm text-muted-foreground">
                            {dias > 0 ? (
                              <>Cantidad: {articulo.cantidad} × {formatCurrency(articulo.precio_unitario)}/día × {dias} {dias === 1 ? 'día' : 'días'}</>
                            ) : (
                              <>Cantidad: {articulo.cantidad} × {formatCurrency(articulo.precio_unitario)}</>
                            )}
                          </p>
                        </div>
                        <p className="font-semibold">{formatCurrency(subtotalArticulo)}</p>
                      </div>
                      {index < pedido.articulos.length - 1 && <Separator />}
                    </div>
                  )
                })}

                <Separator className="my-4" />

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Subtotal</span>
                    <span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{etiquetaIva(tipoDesdeImportes(Number(subtotal), Number(iva)))}</span>
                    <span>{formatCurrency(iva)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between font-bold text-lg">
                    <span>Total</span>
                    <span>{formatCurrency(totalConDias)}</span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground py-8">No hay artículos en este pedido</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Extras y servicios adicionales */}
      <ExtrasPedidoManager
        pedidoId={pedidoId}
        fechaInicio={pedido.fecha_inicio}
        fechaFin={pedido.fecha_fin}
        onUpdate={cargarPedido}
      />

      {/* Facturación Recurrente */}
      <FacturacionRecurrenteManager
        pedidoId={pedidoId}
        fechaInicio={pedido.fecha_inicio}
        fechaFin={pedido.fecha_fin}
        total={totalConDias}
      />

      {/* Presupuesto firmado por el cliente (desde el QR o el enlace) */}
      <PresupuestoFirmado pedidoId={pedido.id} />

      {/* Notas */}
      {pedido.notas && (
        <Card>
          <CardHeader>
            <CardTitle>Notas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">{pedido.notas}</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

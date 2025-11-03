import { getPedidoById } from "@/app/actions/pedidos-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Calendar, MapPin, Phone, Mail, Building2, Package } from "lucide-react"
import Link from "next/link"
import { notFound } from "next/navigation"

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

export default async function PedidoDetailPage({ params }: { params: { id: string } }) {
  const result = await getPedidoById(params.id)

  if (!result.success) {
    return (
      <div className="container mx-auto py-12">
        <Card>
          <CardHeader>
            <CardTitle>Error cargando el pedido</CardTitle>
            <CardDescription>No se pudo obtener la información del pedido.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/pedidos">Volver al listado</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!result.data) {
    return (
      <div className="container mx-auto py-12">
        <Card>
          <CardHeader>
            <CardTitle>Pedido no encontrado</CardTitle>
            <CardDescription>El pedido solicitado no existe o fue eliminado.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/pedidos">Volver al listado</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const pedido = result.data

  // Calcular días de alquiler si hay fecha_inicio y fecha_fin
  const dias = pedido.fecha_inicio && pedido.fecha_fin
    ? Math.ceil(
        (new Date(pedido.fecha_fin).getTime() - new Date(pedido.fecha_inicio).getTime()) 
        / (1000 * 60 * 60 * 24)
      )
    : 0

  // Calcular el total correcto multiplicando por días si aplica
  const calcularTotal = () => {
    if (!pedido.articulos || pedido.articulos.length === 0) {
      return pedido.total || 0
    }
    
    // Si no hay días (pedido sin alquiler), usar precio simple
    if (dias === 0) {
      return pedido.articulos.reduce((sum: number, art: any) => {
        return sum + (art.cantidad * art.precio_unitario)
      }, 0)
    }
    
    // Si hay días, multiplicar por días
    return pedido.articulos.reduce((sum: number, art: any) => {
      return sum + (art.cantidad * art.precio_unitario * dias)
    }, 0)
  }

  const totalConDias = calcularTotal()
  const subtotal = totalConDias / 1.21
  const iva = totalConDias - subtotal

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/pedidos">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Pedido {pedido.numero_pedido || pedido.numeroPedido}</h1>
            <p className="text-muted-foreground">Detalles completos del pedido</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={`/pedidos/${params.id}/editar`}>
              Editar Pedido
            </Link>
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
                  {new Date(pedido.fecha_pedido || pedido.fecha_desde).toLocaleDateString("es-ES", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-green-600" />
              <div>
                <p className="text-sm font-medium">Fecha de Entrega</p>
                <p className="text-sm text-muted-foreground">
                  {pedido.fecha_inicio ? new Date(pedido.fecha_inicio).toLocaleDateString(
                    "es-ES",
                    {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    },
                  ) : 'No especificada'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-red-600" />
              <div>
                <p className="text-sm font-medium">Fecha de Recogida</p>
                <p className="text-sm text-muted-foreground">
                  {pedido.fecha_fin ? new Date(pedido.fecha_fin).toLocaleDateString(
                    "es-ES",
                    {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    },
                  ) : 'No especificada'}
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
                          <p className="font-medium">{articulo.nombre}</p>
                          <p className="text-sm text-muted-foreground">
                            {dias > 0 ? (
                              <>Cantidad: {articulo.cantidad} × €{articulo.precio_unitario.toFixed(2)}/día × {dias} {dias === 1 ? 'día' : 'días'}</>
                            ) : (
                              <>Cantidad: {articulo.cantidad} × €{articulo.precio_unitario.toFixed(2)}</>
                            )}
                          </p>
                        </div>
                        <p className="font-semibold">€{subtotalArticulo.toFixed(2)}</p>
                      </div>
                      {index < pedido.articulos.length - 1 && <Separator />}
                    </div>
                  )
                })}

                <Separator className="my-4" />

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Subtotal</span>
                    <span>€{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>IVA (21%)</span>
                    <span>€{iva.toFixed(2)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between font-bold text-lg">
                    <span>Total</span>
                    <span>€{totalConDias.toFixed(2)}</span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground py-8">No hay artículos en este pedido</p>
            )}
          </div>
        </CardContent>
      </Card>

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

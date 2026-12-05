import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowLeft, Edit, History, TrendingUp, Package, Calendar, User } from "lucide-react"
import Link from "next/link"
import { getArticuloById, getHistorialArticulo } from "@/app/actions/articulos-actions"
import { notFound } from "next/navigation"

export default async function ArticuloDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const result = await getArticuloById((await params).id)
  
  if (!result.success || !result.data) {
    notFound()
  }

  const articulo = result.data
  const historialResult = await getHistorialArticulo((await params).id)
  const historial = historialResult.success ? historialResult.data : []

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Link href="/articulos">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Volver
              </Button>
            </Link>
            <div className="flex-1">
              <h1 className="text-3xl font-bold">{articulo.nombre}</h1>
              <p className="text-muted-foreground">
                Código: {articulo.codigo} | {articulo.categoria}
              </p>
            </div>
            <Button>
              <Edit className="w-4 h-4 mr-2" />
              Editar
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Información Principal */}
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Información del Artículo</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={
                        articulo.imagenes && articulo.imagenes.length > 0 
                          ? articulo.imagenes[0] 
                          : articulo.imagen_url || "/placeholder.svg"
                      }
                      alt={articulo.nombre}
                      className="w-32 h-32 object-cover rounded-lg border"
                    />
                    <div className="flex-1 space-y-2">
                      <p className="text-sm text-muted-foreground">{articulo.descripcion || "Sin descripción"}</p>
                      <div className="flex items-center gap-2">
                        <Badge variant={articulo.activo ? "default" : "secondary"}>
                          {articulo.activo ? "Activo" : "Inactivo"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Tabs defaultValue="historial" className="w-full">
                <TabsList>
                  <TabsTrigger value="historial">
                    <History className="w-4 h-4 mr-2" />
                    Historial Completo
                  </TabsTrigger>
                  <TabsTrigger value="alquileres">
                    <Calendar className="w-4 h-4 mr-2" />
                    Alquileres
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="historial" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>Historial Completo</CardTitle>
                      <CardDescription>Todos los eventos desde la compra del artículo</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {historial.length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-4">
                            No hay eventos registrados para este artículo
                          </p>
                        ) : (
                          historial.map((evento: any) => (
                            <div key={evento.id} className="flex items-center gap-4 p-4 border rounded-lg">
                              <div className="w-2 h-2 rounded-full bg-primary"></div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-medium">{evento.descripcion || evento.tipo_evento}</h4>
                                  <span className="text-sm text-muted-foreground">
                                    {new Date(evento.fecha_evento).toLocaleDateString('es-ES')}
                                  </span>
                                </div>
                                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                  {evento.pedidos && (
                                    <div className="flex items-center gap-1">
                                      <User className="w-3 h-3" />
                                      Pedido #{evento.pedidos.numero_pedido}
                                    </div>
                                  )}
                                  <Badge variant="outline" className="text-xs">
                                    {evento.tipo_evento.replace("_", " ")}
                                  </Badge>
                                </div>
                              </div>
                              <div className="text-right">
                                <p
                                  className={`font-medium ${
                                    evento.importe && evento.importe > 0 
                                      ? "text-green-600" 
                                      : evento.importe && evento.importe < 0 
                                      ? "text-red-600" 
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  {evento.importe ? `€${Math.abs(evento.importe).toFixed(2)}` : "-"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {evento.estado_nuevo || "-"}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="alquileres" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>Historial de Alquileres</CardTitle>
                      <CardDescription>Solo eventos de alquiler completados</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {historial
                          .filter((h: any) => h.tipo_evento === "alquiler_fin")
                          .length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-4">
                            No hay alquileres completados
                          </p>
                        ) : (
                          historial
                            .filter((h: any) => h.tipo_evento === "alquiler_fin")
                            .map((alquiler: any) => (
                              <div key={alquiler.id} className="flex items-center justify-between p-4 border rounded-lg">
                                <div className="flex items-center gap-4">
                                  <Calendar className="w-5 h-5 text-muted-foreground" />
                                  <div>
                                    <h4 className="font-medium">{alquiler.descripcion || "Alquiler completado"}</h4>
                                    <p className="text-sm text-muted-foreground">
                                      {alquiler.pedidos ? `Pedido #${alquiler.pedidos.numero_pedido}` : "-"}
                                    </p>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="font-medium text-green-600">
                                    €{(alquiler.importe || 0).toFixed(2)}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {new Date(alquiler.fecha_evento).toLocaleDateString('es-ES')}
                                  </p>
                                </div>
                              </div>
                            ))
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>

            {/* Panel Lateral */}
            <div className="space-y-6">
              {/* Estadísticas Financieras */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5" />
                    Análisis Financiero
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Coste de Compra</span>
                      <span className="font-medium text-red-600">€{(articulo.coste_compra || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Amortización Total</span>
                      <span className="font-medium text-green-600">€{(articulo.amortizacion_total || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Rentabilidad</span>
                      <span className="font-medium text-blue-600">
                        {articulo.coste_compra && articulo.coste_compra > 0 
                          ? ((articulo.amortizacion_total || 0) / articulo.coste_compra * 100).toFixed(1)
                          : "0.0"}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Veces Alquilado</span>
                      <span className="font-medium">{articulo.veces_alquilado || 0}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium">Beneficio Neto</span>
                      <span className="font-bold text-green-600">
                        €{((articulo.amortizacion_total || 0) - (articulo.coste_compra || 0)).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Información de Compra */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="w-5 h-5" />
                    Información de Compra
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <p className="text-sm text-muted-foreground">Fecha de Compra</p>
                    <p className="font-medium">
                      {articulo.fecha_compra 
                        ? new Date(articulo.fecha_compra).toLocaleDateString('es-ES')
                        : "No especificada"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Proveedor</p>
                    <p className="font-medium">{articulo.proveedor || "No especificado"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Días en Inventario</p>
                    <p className="font-medium">
                      {articulo.fecha_compra 
                        ? Math.floor(
                            (new Date().getTime() - new Date(articulo.fecha_compra).getTime()) / (1000 * 60 * 60 * 24),
                          )
                        : 0}{" "}
                      días
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

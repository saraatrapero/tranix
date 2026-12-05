"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Loader2, Plus, Minus, Trash2, AlertTriangle } from "lucide-react"
import { getPedidoById, updatePedido, eliminarItemPedido, agregarItemPedido } from "@/app/actions/pedidos-actions"
import { verificarDisponibilidad } from "@/app/actions/stock-actions"
import { getArticulos } from "@/app/actions/articulos-actions"
import { getExtrasPedido } from "@/app/actions/extras-actions"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

export default function EditarPedidoPage() {
  const router = useRouter()
  const params = useParams()
  const id = params?.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pedido, setPedido] = useState<any>(null)
  const [articulosPedido, setArticulosPedido] = useState<any[]>([])
  const [extrasPedido, setExtrasPedido] = useState<any[]>([])
  const [mostrarSelectorArticulos, setMostrarSelectorArticulos] = useState(false)
  const [articulosDisponibles, setArticulosDisponibles] = useState<any[]>([])
  const [cargandoArticulos, setCargandoArticulos] = useState(false)
  const [formData, setFormData] = useState({
    estado: "",
    notas: "",
    fecha_inicio: "",
    fecha_fin: "",
    calle: "",
    codigo_postal: "",
    ciudad: "",
    cliente_nombre: "",
    cliente_email: "",
    cliente_telefono: "",
  })

  useEffect(() => {
    // Validar que el ID sea válido (no sea el template string literal)
    if (id && id !== '[id]' && !id.includes('[')) {
      cargarPedido()
    } else if (id === '[id]' || id?.includes('[')) {
      console.warn('⚠️ ID inválido detectado durante hot reload:', id)
    }
  }, [id])

  const cargarPedido = async () => {
    try {
      setLoading(true)
      const resultado = await getPedidoById(id)
      if (resultado.success && resultado.data) {
        setPedido(resultado.data)
        setArticulosPedido(resultado.data.items || resultado.data.articulos || [])
        
        // Cargar extras del pedido
        const resultadoExtras = await getExtrasPedido(id)
        if (resultadoExtras.success) {
          setExtrasPedido(resultadoExtras.data || [])
          console.log('🔍 [EditarPedido] Extras cargados:', resultadoExtras.data?.length || 0)
        } else {
          console.error('Error al cargar extras del pedido:', resultadoExtras.error)
        }
        
        setFormData({
          estado: resultado.data.estado || "",
          notas: resultado.data.notas || "",
          fecha_inicio: resultado.data.fecha_inicio?.split('T')[0] || "",
          fecha_fin: resultado.data.fecha_fin?.split('T')[0] || "",
          calle: resultado.data.calle || "",
          codigo_postal: resultado.data.codigo_postal || "",
          ciudad: resultado.data.ciudad || "",
          cliente_nombre: resultado.data.cliente_nombre || "",
          cliente_email: resultado.data.cliente_email || "",
          cliente_telefono: resultado.data.cliente_telefono || "",
        })
      } else {
        console.error('Error al cargar pedido:', (resultado as any).error)
        alert(`❌ Error al cargar el pedido: ${(resultado as any).error || 'Error desconocido'}`)
      }
    } catch (error) {
      console.error('Error inesperado al cargar pedido:', error)
      alert('❌ Error inesperado al cargar el pedido')
    } finally {
      setLoading(false)
    }
  }

  const cargarArticulosDisponibles = async () => {
    setCargandoArticulos(true)
    const resultado = await getArticulos({})
    if (resultado.success) {
      const idsExistentes = new Set(articulosPedido.map(item => item.articulo_id))
      setArticulosDisponibles(
        resultado.data.filter((art: any) => !idsExistentes.has(art.id))
      )
    }
    setCargandoArticulos(false)
  }

  const agregarArticuloAPedido = async (articulo: any, cantidad: number) => {
    try {
      if (!formData.fecha_inicio || !formData.fecha_fin) {
        alert('⚠️ Debes tener fechas de inicio y fin para agregar artículos')
        return
      }

      const verificacion = await verificarDisponibilidad({
        articulo_id: articulo.id,
        cantidad_solicitada: cantidad,
        fecha_inicio: formData.fecha_inicio,
        fecha_fin: formData.fecha_fin,
        excluir_reserva_id: id,
      })

      if (!verificacion.hayDisponibilidad) {
        alert(`❌ ${verificacion.mensaje}`)
        return
      }

      const resultado = await agregarItemPedido(id, {
        articulo_id: articulo.id,
        articulo_codigo: articulo.codigo || 'N/A',
        articulo_nombre: articulo.nombre,
        cantidad,
        precio_unitario: articulo.precio_por_dia || articulo.precio_dia || 0
      })

      if (resultado.success) {
        setMostrarSelectorArticulos(false)
        await cargarPedido()
        alert("✅ Artículo agregado correctamente")
      } else {
        alert(`❌ Error al agregar: ${resultado.error || 'Error desconocido'}`)
      }
    } catch (error) {
      console.error('Error al agregar artículo:', error)
      alert(`❌ Error inesperado al agregar artículo`)
    }
  }

  const actualizarCantidad = (itemId: string, nuevaCantidad: number) => {
    if (nuevaCantidad < 1) return
    setArticulosPedido(articulosPedido.map(item => 
      item.id === itemId ? { ...item, cantidad: nuevaCantidad } : item
    ))
  }

  const eliminarArticulo = (itemId: string) => {
    if (articulosPedido.length === 1) {
      alert("⚠️ No puedes eliminar el último artículo. El pedido debe tener al menos un artículo.")
      return
    }
    if (confirm("¿Estás seguro de eliminar este artículo?")) {
      eliminarItemPedido(itemId, id).then((resultado) => {
        if (resultado.success) {
          setArticulosPedido(articulosPedido.filter(item => item.id !== itemId))
        } else {
          alert(`❌ Error al eliminar: ${resultado.error}`)
        }
      })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    // Verificar disponibilidad de stock si se cambiaron las fechas o cantidades
    if (formData.fecha_inicio && formData.fecha_fin) {
      for (const item of articulosPedido) {
        const verificacion = await verificarDisponibilidad({
          articulo_id: item.articulo_id,
          cantidad_solicitada: item.cantidad,
          fecha_inicio: formData.fecha_inicio,
          fecha_fin: formData.fecha_fin,
          excluir_reserva_id: id,
        })

        if (!verificacion.hayDisponibilidad) {
          alert(`❌ ${verificacion.mensaje}\n\nArtículo: ${item.articulo_nombre || item.nombre}`)
          setSaving(false)
          return
        }
      }
    }

    // Preparar items actualizados
    const itemsActualizados = articulosPedido.map(item => ({
      id: item.id,
      cantidad: item.cantidad
    }))

    const resultado = await updatePedido(id, {
      ...formData,
      items: itemsActualizados
    })

    if (resultado.success) {
      alert("✅ Pedido actualizado correctamente")
      router.push(`/pedidos/${id}`)
    } else {
      alert(`❌ Error al actualizar: ${resultado.error}`)
    }

    setSaving(false)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  if (!pedido) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p>Pedido no encontrado</p>
        </div>
      </div>
    )
  }

  // Verificar si el pedido tiene albaranes
  console.log('🔍 [EditarPedido] Pedido completo:', pedido)
  console.log('🔍 [EditarPedido] tiene_albaranes:', pedido.tiene_albaranes)
  console.log('🔍 [EditarPedido] albaranes:', pedido.albaranes)
  
  const tieneAlbaranes = pedido.tiene_albaranes || (pedido.albaranes && pedido.albaranes.length > 0)
  console.log('🔍 [EditarPedido] Resultado tieneAlbaranes:', tieneAlbaranes)

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center gap-4">
              <Button 
                variant="ghost" 
                size="icon"
                onClick={() => router.push(`/pedidos/${id}`)}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold">Editar Pedido</h1>
                <p className="text-muted-foreground">
                  {pedido.numero_pedido} - {pedido.cliente_nombre}
                </p>
              </div>
            </div>

            {tieneAlbaranes && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>⚠️ Pedido con Albaranes</AlertTitle>
                <AlertDescription>
                  Este pedido ya tiene albaranes creados. No se pueden editar artículos ni cantidades.
                  Solo puedes modificar el estado, fechas y notas.
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit}>
            <Card>
              <CardHeader>
                <CardTitle>Información del Pedido</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fecha_inicio">Fecha de Inicio</Label>
                    <Input
                      id="fecha_inicio"
                      type="date"
                      value={formData.fecha_inicio}
                      onChange={(e) => setFormData({ ...formData, fecha_inicio: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fecha_fin">Fecha de Fin</Label>
                    <Input
                      id="fecha_fin"
                      type="date"
                      value={formData.fecha_fin}
                      onChange={(e) => setFormData({ ...formData, fecha_fin: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="estado">Estado</Label>
                  <Select
                    value={formData.estado}
                    onValueChange={(value) => setFormData({ ...formData, estado: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar estado" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pendiente">Pendiente</SelectItem>
                      <SelectItem value="confirmado">Confirmado</SelectItem>
                      <SelectItem value="en_preparacion">En Preparación</SelectItem>
                      <SelectItem value="enviado">Enviado</SelectItem>
                      <SelectItem value="entregado">Entregado</SelectItem>
                      <SelectItem value="completado">Completado</SelectItem>
                      <SelectItem value="cancelado">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="notas">Notas</Label>
                  <Textarea
                    id="notas"
                    rows={4}
                    placeholder="Notas adicionales del pedido..."
                    value={formData.notas}
                    onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>

            <Separator className="my-4" />

            <Card>
              <CardHeader>
                <CardTitle>Artículos del Pedido</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between mb-4">
                  <Badge variant="secondary">
                    {articulosPedido.length} artículo(s)
                  </Badge>
                </div>

                {articulosPedido.length > 0 ? (
                  <div className="space-y-3">
                    {articulosPedido.map((item: any) => (
                      <Card key={item.id} className="p-4">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <p className="font-medium">{item.articulo_nombre || item.nombre}</p>
                            <p className="text-sm text-muted-foreground">
                              {item.articulo_codigo && `Código: ${item.articulo_codigo}`}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              €{item.precio_unitario || 0} {item.unidad_facturacion || (item.tipo_facturacion ? `por ${item.tipo_facturacion}` : '/día')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 w-8 p-0"
                              onClick={() => actualizarCantidad(item.id, item.cantidad - 1)}
                              disabled={item.cantidad <= 1 || tieneAlbaranes}
                            >
                              <Minus className="h-4 w-4" />
                            </Button>
                            <span className="w-12 text-center font-medium">
                              {item.cantidad}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 w-8 p-0"
                              onClick={() => actualizarCantidad(item.id, item.cantidad + 1)}
                              disabled={tieneAlbaranes}
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive ml-2"
                              onClick={() => eliminarArticulo(item.id)}
                              disabled={articulosPedido.length === 1 || tieneAlbaranes}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No hay artículos en este pedido
                  </p>
                )}

                {!tieneAlbaranes && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full mt-4"
                    onClick={() => {
                      setMostrarSelectorArticulos(true)
                      cargarArticulosDisponibles()
                    }}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Agregar Artículo
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Extras del Pedido */}
            <Card>
              <CardHeader>
                <CardTitle>Extras y Servicios Adicionales</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between mb-4">
                  <Badge variant="secondary">
                    {extrasPedido.length} extra(s)
                  </Badge>
                </div>

                {extrasPedido.length > 0 ? (
                  <div className="space-y-3">
                    {extrasPedido.map((extra: any) => (
                      <Card key={extra.id} className="p-4">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <p className="font-medium">{extra.nombre}</p>
                            {extra.descripcion && (
                              <p className="text-sm text-muted-foreground">{extra.descripcion}</p>
                            )}
                            <p className="text-sm text-muted-foreground">
                              Cantidad: {extra.cantidad} × €{extra.precio_unitario || 0} = €{extra.subtotal || 0}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium">€{extra.subtotal || 0}</p>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No hay extras en este pedido
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Información del Cliente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div>
                  <span className="font-medium">Cliente: </span>
                  <span>{pedido.cliente_nombre || pedido.usuarios?.nombre || "N/A"}</span>
                </div>
                <div>
                  <span className="font-medium">Email: </span>
                  <span>{pedido.cliente_email || pedido.usuarios?.email || "N/A"}</span>
                </div>
                <div>
                  <span className="font-medium">Teléfono: </span>
                  <span>{pedido.cliente_telefono || pedido.usuarios?.telefono || "N/A"}</span>
                </div>
                {pedido.cliente_empresa && (
                  <div>
                    <span className="font-medium">Empresa: </span>
                    <span>{pedido.cliente_empresa}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
              <Button 
                type="button" 
                variant="outline"
                onClick={() => router.push(`/pedidos/${id}`)}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  "Guardar Cambios"
                )}
              </Button>
            </div>
          </form>

          {/* Modal para agregar artículos */}
          <Dialog open={mostrarSelectorArticulos} onOpenChange={setMostrarSelectorArticulos}>
            <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Agregar Artículos al Pedido</DialogTitle>
                <DialogDescription>
                  Selecciona los artículos que deseas agregar. Se verificará su disponibilidad.
                </DialogDescription>
              </DialogHeader>

              {cargandoArticulos ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : articulosDisponibles.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No hay más artículos disponibles para agregar
                </p>
              ) : (
                <div className="space-y-3">
                  {articulosDisponibles.map((articulo) => (
                    <Card key={articulo.id} className="p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex-1">
                          <p className="font-medium">{articulo.nombre}</p>
                          <p className="text-sm text-muted-foreground">
                            Código: {articulo.codigo || 'N/A'}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            €{articulo.precio_por_dia || articulo.precio_dia || 0}/día
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {articulo.categoria_string || articulo.categoria || 'Sin categoría'}
                          </p>
                        </div>
                        <Button
                          onClick={() => agregarArticuloAPedido(articulo, 1)}
                          size="sm"
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          Agregar
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </DialogContent>
          </Dialog>
          </div>
        </main>
      </div>
    </div>
  )
}

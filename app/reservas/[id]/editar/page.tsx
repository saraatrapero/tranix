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
import { ArrowLeft, Loader2, Plus, Minus, Trash2 } from "lucide-react"
import { getReservaById, updateReserva, eliminarItemReserva, agregarItemReserva } from "@/app/actions/reservas-actions"
import { verificarDisponibilidad } from "@/app/actions/stock-actions"
import { getArticulos } from "@/app/actions/articulos-actions"
import { ExtrasReservaManager } from "@/components/reservas/extras-reserva-manager"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export default function EditarReservaPage() {
  const router = useRouter()
  const params = useParams()
  const id = params?.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reserva, setReserva] = useState<any>(null)
  const [articulosReserva, setArticulosReserva] = useState<any[]>([])
  const [extrasReserva, setExtrasReserva] = useState<any[]>([])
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
    nombre_evento: "",
  })

  useEffect(() => {
    // Validar que el ID sea válido (no sea el template string literal)
    if (id && id !== '[id]' && !id.includes('[')) {
      cargarReserva()
    } else if (id === '[id]' || id?.includes('[')) {
      console.warn('⚠️ ID inválido detectado durante hot reload:', id)
    }
  }, [id])

  const cargarReserva = async () => {
    try {
      setLoading(true)
      const resultado = await getReservaById(id)
      if (resultado.success && resultado.data) {
        setReserva(resultado.data)
        setArticulosReserva(resultado.data.items || [])
        setExtrasReserva(resultado.data.extras || [])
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
          nombre_evento: resultado.data.nombre_evento || "",
        })
      } else {
        console.error('Error al cargar reserva:', resultado.error)
        alert(`❌ Error al cargar la reserva: ${resultado.error || 'Error desconocido'}`)
      }
    } catch (error) {
      console.error('Error inesperado al cargar reserva:', error)
      alert('❌ Error inesperado al cargar la reserva')
    } finally {
      setLoading(false)
    }
  }

  const cargarArticulosDisponibles = async () => {
    setCargandoArticulos(true)
    const resultado = await getArticulos({})
    if (resultado.success) {
      // Filtrar artículos que ya están en la reserva
      const idsExistentes = new Set(articulosReserva.map(item => item.articulo_id))
      setArticulosDisponibles(
        resultado.data.filter((art: any) => !idsExistentes.has(art.id))
      )
    }
    setCargandoArticulos(false)
  }

  const agregarArticuloAReserva = async (articulo: any, cantidad: number) => {
    try {
      // Verificar que tenemos fechas
      if (!formData.fecha_inicio || !formData.fecha_fin) {
        alert('⚠️ Debes tener fechas de inicio y fin para agregar artículos')
        return
      }

      // Verificar disponibilidad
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

      // Agregar a la base de datos
      const resultado = await agregarItemReserva(id, {
        articulo_id: articulo.id,
        articulo_codigo: articulo.codigo || 'N/A',
        articulo_nombre: articulo.nombre,
        cantidad,
        precio_unitario: articulo.precio_por_dia || articulo.precio_dia || 0
      })

      if (resultado.success) {
        // Cerrar modal primero
        setMostrarSelectorArticulos(false)
        
        // Recargar la reserva para obtener los datos actualizados
        await cargarReserva()
        
        // Mostrar confirmación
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
    setArticulosReserva(articulosReserva.map(item => 
      item.id === itemId ? { ...item, cantidad: nuevaCantidad } : item
    ))
  }

  const eliminarArticulo = (itemId: string) => {
    if (articulosReserva.length === 1) {
      alert("⚠️ No puedes eliminar el último artículo. La reserva debe tener al menos un artículo.")
      return
    }
    if (confirm("¿Estás seguro de eliminar este artículo?")) {
      // Eliminar inmediatamente en la base de datos
      eliminarItemReserva(itemId, id).then((resultado) => {
        if (resultado.success) {
          setArticulosReserva(articulosReserva.filter(item => item.id !== itemId))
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
      for (const item of articulosReserva) {
        const verificacion = await verificarDisponibilidad({
          articulo_id: item.articulo_id,
          cantidad_solicitada: item.cantidad,
          fecha_inicio: formData.fecha_inicio,
          fecha_fin: formData.fecha_fin,
          excluir_reserva_id: id, // Excluir esta reserva del cálculo
        })

        if (!verificacion.hayDisponibilidad) {
          alert(`❌ ${verificacion.mensaje}\n\nArtículo: ${item.articulo_nombre}`)
          setSaving(false)
          return
        }
      }
    }

    // Preparar items actualizados
    const itemsActualizados = articulosReserva.map(item => ({
      id: item.id,
      cantidad: item.cantidad
    }))

    const resultado = await updateReserva(id, {
      ...formData,
      items: itemsActualizados
    })
    
    if (resultado.success) {
      alert("✅ Reserva actualizada correctamente")
      router.push(`/reservas/${id}`)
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
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    )
  }

  if (!reserva) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p>Reserva no encontrada</p>
        </div>
      </div>
    )
  }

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
                onClick={() => router.push(`/reservas/${id}`)}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold">Editar Reserva</h1>
                <p className="text-muted-foreground">
                  {reserva.numero_reserva} - {reserva.cliente_nombre}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              <Card>
                <CardHeader>
                  <CardTitle>Información de la Reserva</CardTitle>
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
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="fecha_fin">Fecha de Fin</Label>
                      <Input
                        id="fecha_fin"
                        type="date"
                        value={formData.fecha_fin}
                        onChange={(e) => setFormData({ ...formData, fecha_fin: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="nombre_evento">Nombre del Evento</Label>
                    <Input
                      id="nombre_evento"
                      value={formData.nombre_evento}
                      onChange={(e) => setFormData({ ...formData, nombre_evento: e.target.value })}
                      placeholder="Ej: Boda García-López, Feria de Abril..."
                    />
                    <p className="text-xs text-muted-foreground">
                      Identificador del evento para búsquedas posteriores
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="estado">Estado</Label>
                    <Select
                      value={formData.estado}
                      onValueChange={(value) => setFormData({ ...formData, estado: value })}
                    >
                      <SelectTrigger id="estado">
                        <SelectValue placeholder="Selecciona un estado" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pendiente">Pendiente</SelectItem>
                        <SelectItem value="confirmada">Confirmada</SelectItem>
                        <SelectItem value="en_proceso">En Proceso</SelectItem>
                        <SelectItem value="completada">Completada</SelectItem>
                        <SelectItem value="cancelada">Cancelada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Separator className="my-4" />

                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold">Información del Cliente</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="cliente_nombre">Nombre del Cliente</Label>
                        <Input
                          id="cliente_nombre"
                          type="text"
                          value={formData.cliente_nombre}
                          onChange={(e) => setFormData({ ...formData, cliente_nombre: e.target.value })}
                          placeholder="Nombre completo"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="cliente_telefono">Teléfono</Label>
                        <Input
                          id="cliente_telefono"
                          type="tel"
                          value={formData.cliente_telefono}
                          onChange={(e) => setFormData({ ...formData, cliente_telefono: e.target.value })}
                          placeholder="+34 600 000 000"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="cliente_email">Email</Label>
                      <Input
                        id="cliente_email"
                        type="email"
                        value={formData.cliente_email}
                        onChange={(e) => setFormData({ ...formData, cliente_email: e.target.value })}
                        placeholder="cliente@email.com"
                      />
                    </div>

                    <div className="space-y-4">
                      <h4 className="font-medium">Dirección de Entrega</h4>
                      
                      <div className="space-y-2">
                        <Label htmlFor="calle">Calle y Número</Label>
                        <Input
                          id="calle"
                          type="text"
                          value={formData.calle}
                          onChange={(e) => setFormData({ ...formData, calle: e.target.value })}
                          placeholder="Calle Principal, 123"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="codigo_postal">Código Postal</Label>
                          <Input
                            id="codigo_postal"
                            type="text"
                            value={formData.codigo_postal}
                            onChange={(e) => setFormData({ ...formData, codigo_postal: e.target.value })}
                            placeholder="28001"
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="ciudad">Ciudad</Label>
                          <Input
                            id="ciudad"
                            type="text"
                            value={formData.ciudad}
                            onChange={(e) => setFormData({ ...formData, ciudad: e.target.value })}
                            placeholder="Madrid"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <div className="space-y-2">
                    <Label htmlFor="notas">Notas</Label>
                    <Textarea
                      id="notas"
                      rows={4}
                      value={formData.notas}
                      onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                      placeholder="Notas adicionales sobre la reserva..."
                    />
                  </div>

                  <Separator className="my-4" />

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Artículos de la Reserva</h3>
                      <Badge variant="secondary">
                        {articulosReserva.length} artículo(s)
                      </Badge>
                    </div>
                    
                    {articulosReserva.length > 0 ? (
                      <div className="space-y-3">
                        {articulosReserva.map((item: any) => (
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
                                  disabled={item.cantidad <= 1}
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
                                >
                                  <Plus className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0 text-destructive ml-2"
                                  onClick={() => eliminarArticulo(item.id)}
                                  disabled={articulosReserva.length === 1}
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
                        No hay artículos en esta reserva
                      </p>
                    )}
                    
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setMostrarSelectorArticulos(true)
                        cargarArticulosDisponibles()
                      }}
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Agregar Artículo
                    </Button>
                  </div>

                  <div className="flex justify-end gap-2 pt-4">
                    <Button 
                      type="button" 
                      variant="outline"
                      onClick={() => router.push(`/reservas/${id}`)}
                      disabled={saving}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Guardando...
                        </>
                      ) : (
                        "Guardar Cambios"
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>

            {/* Extras y servicios adicionales */}
            {reserva && (
              <ExtrasReservaManager
                reservaId={id}
                fechaInicio={reserva.fecha_inicio}
                fechaFin={reserva.fecha_fin}
                onUpdate={cargarReserva}
              />
            )}

            {/* Modal para agregar artículos */}
            <Dialog open={mostrarSelectorArticulos} onOpenChange={setMostrarSelectorArticulos}>
              <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Agregar Artículos a la Reserva</DialogTitle>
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
                            onClick={() => agregarArticuloAReserva(articulo, 1)}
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

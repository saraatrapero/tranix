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
import Link from "next/link"
import { getReservaById, updateReserva, eliminarItemReserva } from "@/app/actions/reservas-actions"

export default function EditarReservaPage() {
  const router = useRouter()
  const params = useParams()
  const id = params?.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reserva, setReserva] = useState<any>(null)
  const [articulosReserva, setArticulosReserva] = useState<any[]>([])
  const [formData, setFormData] = useState({
    estado: "",
    notas: "",
    fecha_inicio: "",
    fecha_fin: "",
    direccion_entrega: "",
    cliente_nombre: "",
    cliente_email: "",
    cliente_telefono: "",
  })

  useEffect(() => {
    if (id) {
      cargarReserva()
    }
  }, [id])

  const cargarReserva = async () => {
    setLoading(true)
    const resultado = await getReservaById(id)
    if (resultado.success && resultado.data) {
      setReserva(resultado.data)
      setArticulosReserva(resultado.data.items || [])
      setFormData({
        estado: resultado.data.estado || "",
        notas: resultado.data.notas || "",
        fecha_inicio: resultado.data.fecha_inicio?.split('T')[0] || "",
        fecha_fin: resultado.data.fecha_fin?.split('T')[0] || "",
        direccion_entrega: resultado.data.direccion_entrega || "",
        cliente_nombre: resultado.data.cliente_nombre || "",
        cliente_email: resultado.data.cliente_email || "",
        cliente_telefono: resultado.data.cliente_telefono || "",
      })
    }
    setLoading(false)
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
              <Link href={`/reservas/${id}`}>
                <Button variant="ghost" size="icon">
                  <ArrowLeft className="w-5 h-5" />
                </Button>
              </Link>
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

                    <div className="space-y-2">
                      <Label htmlFor="direccion_entrega">Dirección de Entrega</Label>
                      <Textarea
                        id="direccion_entrega"
                        rows={3}
                        value={formData.direccion_entrega}
                        onChange={(e) => setFormData({ ...formData, direccion_entrega: e.target.value })}
                        placeholder="Dirección completa donde se entregará el pedido"
                      />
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
                                  €{item.precio_unitario || 0}/día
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
                  </div>

                  <div className="flex justify-end gap-2 pt-4">
                    <Link href={`/reservas/${id}`}>
                      <Button type="button" variant="outline">
                        Cancelar
                      </Button>
                    </Link>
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
          </div>
        </main>
      </div>
    </div>
  )
}

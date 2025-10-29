"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft, Loader2 } from "lucide-react"
import Link from "next/link"
import { getPedidoById, updatePedido } from "@/app/actions/pedidos-actions"

export default function EditarPedidoPage() {
  const router = useRouter()
  const params = useParams()
  const id = params?.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pedido, setPedido] = useState<any>(null)
  const [formData, setFormData] = useState({
    estado: "",
    notas: "",
    fecha_inicio: "",
    fecha_fin: "",
  })

  useEffect(() => {
    if (id) {
      cargarPedido()
    }
  }, [id])

  const cargarPedido = async () => {
    setLoading(true)
    const resultado = await getPedidoById(id)
    if (resultado.success && resultado.data) {
      setPedido(resultado.data)
      setFormData({
        estado: resultado.data.estado || "",
        notas: resultado.data.notas || "",
        fecha_inicio: resultado.data.fecha_inicio?.split('T')[0] || "",
        fecha_fin: resultado.data.fecha_fin?.split('T')[0] || "",
      })
    }
    setLoading(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    const resultado = await updatePedido(id, formData)

    if (resultado.success) {
      router.push(`/pedidos/${id}`)
      router.refresh()
    } else {
      alert("Error al actualizar pedido: " + resultado.error)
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
        <div className="flex-1 flex flex-col">
          <main className="flex-1 p-6">
            <div className="text-center py-12">
              <p className="text-muted-foreground">Pedido no encontrado</p>
              <Link href="/pedidos">
                <Button variant="outline" className="mt-4">
                  Volver a pedidos
                </Button>
              </Link>
            </div>
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Link href={`/pedidos/${id}`}>
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Volver
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold">Editar Pedido</h1>
              <p className="text-muted-foreground">
                {pedido.numero_pedido || `Pedido ${id.slice(0, 8)}`}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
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
              <Link href={`/pedidos/${id}`}>
                <Button type="button" variant="outline">
                  Cancelar
                </Button>
              </Link>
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
        </main>
      </div>
    </div>
  )
}

"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft, Save } from "lucide-react"
import Link from "next/link"
import { createAlbaran } from "@/app/actions/albaranes-actions"
import { getPedidos } from "@/app/actions/pedidos-actions"
import { getUsuariosByPerfil } from "@/app/actions/admin-usuarios-actions"

export function NuevoAlbaranForm() {
  const router = useRouter()

  const [formData, setFormData] = useState({
    numeroAlbaran: `ALB-2025-${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
    pedidoId: null as string | null,
    tipo: "entrega" as "entrega" | "recogida",
    fechaEmision: new Date().toISOString().split("T")[0],
    fechaEntrega: "",
    direccionEntrega: "",
    responsableEntrega: "",
    observaciones: "",
  })

  const [pedidos, setPedidos] = useState<any[]>([])
  const [conductores, setConductores] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState<any>(null)

  useEffect(() => {
    const loadData = async () => {
      try {
        const [resultPedidos, resultConductores] = await Promise.all([
          getPedidos(),
          getUsuariosByPerfil("conductor")
        ])
        
        if (resultPedidos.success && resultPedidos.data) {
          setPedidos(resultPedidos.data)
          console.log("[v0] Pedidos cargados:", resultPedidos.data.length)
        }
        
        if (resultConductores.success && resultConductores.data) {
          setConductores(resultConductores.data)
          console.log("[v0] Conductores cargados:", resultConductores.data.length)
        }
      } catch (error) {
        console.error("[v0] Error cargando datos:", error)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  useEffect(() => {
    if (formData.pedidoId) {
      const pedido = pedidos.find((p) => p.id === formData.pedidoId)
      if (pedido) {
        console.log("[v0] Pedido seleccionado:", {
          id: pedido.id,
          numero: pedido.numero_pedido,
          items: pedido.articulos?.length || 0
        })
        setPedidoSeleccionado(pedido)
        setFormData((prev) => ({
          ...prev,
          fechaEntrega: pedido.fecha_inicio || "",
          direccionEntrega:
            `${pedido.calle || ""}, ${pedido.codigo_postal || ""} ${pedido.ciudad || ""}`.trim(),
        }))
      }
    } else {
      setPedidoSeleccionado(null)
    }
  }, [formData.pedidoId, pedidos])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.pedidoId) {
      alert("Por favor selecciona un pedido")
      return
    }

    if (!pedidoSeleccionado) {
      alert("No se ha cargado el pedido seleccionado")
      return
    }

    if (!Array.isArray(pedidoSeleccionado.articulos) || pedidoSeleccionado.articulos.length === 0) {
      alert("El pedido seleccionado no tiene artículos. No se puede crear el albarán.")
      return
    }

    try {
      console.log("[v0] Creando nuevo albarán:", {
        formData,
        pedido_items: pedidoSeleccionado.articulos.length
      })

      const result = await createAlbaran({
        numero_albaran: formData.numeroAlbaran,
        pedido_id: formData.pedidoId,
        tipo: formData.tipo,
        fecha_emision: formData.fechaEmision,
        fecha_entrega: formData.fechaEntrega,
        direccion_entrega: formData.direccionEntrega,
        responsable_entrega: formData.responsableEntrega,
        observaciones: formData.observaciones,
        estado: "pendiente",
      })

      if (result.success) {
        console.log("[v0] Albarán creado exitosamente")
        router.push("/facturacion")
      } else {
        console.error("[v0] Error al crear albarán:", result.error)
        alert("Error al crear el albarán: " + result.error)
      }
    } catch (error) {
      console.error("[v0] Error al crear albarán:", error)
      alert("Error al crear el albarán")
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/facturacion">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Volver
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold">Nuevo Albarán</h1>
            <p className="text-muted-foreground mt-1">Crear un nuevo albarán de entrega o recogida</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información General</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="numeroAlbaran">Número de Albarán</Label>
                <Input
                  id="numeroAlbaran"
                  value={formData.numeroAlbaran}
                  onChange={(e) => setFormData({ ...formData, numeroAlbaran: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="tipo">Tipo de Albarán</Label>
                <Select value={formData.tipo} onValueChange={(value: "entrega" | "recogida") => setFormData({ ...formData, tipo: value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entrega">Entrega</SelectItem>
                    <SelectItem value="recogida">Recogida</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="pedidoId">Pedido Asociado</Label>
                <Select
                  value={formData.pedidoId || ""}
                  onValueChange={(value) => setFormData({ ...formData, pedidoId: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={loading ? "Cargando..." : "Seleccionar pedido"} />
                  </SelectTrigger>
                  <SelectContent>
                    {pedidos.map((pedido) => (
                      <SelectItem
                        key={pedido.id}
                        value={pedido.id}
                      >{`${pedido.numero_pedido} - ${pedido.cliente_nombre}`}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="fechaEmision">Fecha de Emisión</Label>
                <Input
                  id="fechaEmision"
                  type="date"
                  value={formData.fechaEmision}
                  onChange={(e) => setFormData({ ...formData, fechaEmision: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="fechaEntrega">Fecha de Entrega/Recogida Prevista</Label>
                <Input
                  id="fechaEntrega"
                  type="date"
                  value={formData.fechaEntrega}
                  onChange={(e) => setFormData({ ...formData, fechaEntrega: e.target.value })}
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="direccionEntrega">Dirección de Entrega</Label>
              <Textarea
                id="direccionEntrega"
                value={formData.direccionEntrega}
                onChange={(e) => setFormData({ ...formData, direccionEntrega: e.target.value })}
                placeholder="Dirección completa de entrega..."
                rows={2}
                required
              />
            </div>

            <div>
              <Label htmlFor="responsableEntrega">Responsable de Entrega (Conductor)</Label>
              <Select
                value={formData.responsableEntrega}
                onValueChange={(value) => setFormData({ ...formData, responsableEntrega: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={loading ? "Cargando conductores..." : "Seleccionar conductor"} />
                </SelectTrigger>
                <SelectContent>
                  {conductores.map((conductor) => (
                    <SelectItem key={conductor.id} value={conductor.id}>
                      {conductor.nombre} {conductor.apellidos}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="observaciones">Observaciones</Label>
              <Textarea
                id="observaciones"
                value={formData.observaciones}
                onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                placeholder="Observaciones adicionales..."
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Artículos del Pedido</CardTitle>
          </CardHeader>
          <CardContent>
            {!pedidoSeleccionado ? (
              <p className="text-sm text-muted-foreground">Selecciona un pedido para ver los artículos</p>
            ) : !Array.isArray(pedidoSeleccionado.articulos) || pedidoSeleccionado.articulos.length === 0 ? (
              <p className="text-sm text-destructive">
                ⚠️ El pedido seleccionado no tiene artículos
                {typeof pedidoSeleccionado.articulos === 'number' && ` (${pedidoSeleccionado.articulos} artículos sin detalles)`}
              </p>
            ) : (
              <div className="space-y-3">
                {pedidoSeleccionado.articulos.map((item: any, index: number) => (
                  <div key={index} className="flex items-center justify-between p-3 border rounded-lg bg-muted/50">
                    <div className="flex-1">
                      <p className="font-medium">{item.articulo_nombre}</p>
                      <p className="text-sm text-muted-foreground">
                        Código: {item.articulo_codigo || 'N/A'} · Precio: €{item.precio_unitario}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">x{item.cantidad}</p>
                      <p className="text-sm text-muted-foreground">
                        €{(item.precio_unitario * item.cantidad).toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="pt-3 border-t">
                  <div className="flex justify-between items-center">
                    <span className="font-medium">Total artículos:</span>
                    <span className="font-bold">{pedidoSeleccionado.articulos.length}</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => router.push("/facturacion")}>
            Cancelar
          </Button>
          <Button type="submit">
            <Save className="w-4 h-4 mr-2" />
            Crear Albarán
          </Button>
        </div>
      </form>
    </div>
  )
}

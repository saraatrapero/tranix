"use client"
import { avisar } from "@/lib/avisos"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Trash2, Edit, DollarSign } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import {
  getExtrasReserva,
  agregarExtraReserva,
  updateExtraReserva,
  eliminarExtraReserva,
  getTiposExtras,
  type ExtraReserva,
  type TipoExtra,
} from "@/app/actions/extras-actions"
import { confirmar } from "@/lib/confirmar"

interface ExtrasReservaManagerProps {
  reservaId: string
  fechaInicio: string
  fechaFin: string
  onUpdate?: () => void
}

export function ExtrasReservaManager({
  reservaId,
  fechaInicio,
  fechaFin,
  onUpdate,
}: ExtrasReservaManagerProps) {
  const [extras, setExtras] = useState<ExtraReserva[]>([])
  const [tiposExtras, setTiposExtras] = useState<TipoExtra[]>([])
  const [loading, setLoading] = useState(true)
  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState<ExtraReserva | null>(null)

  // Formulario
  const [tipoSeleccionado, setTipoSeleccionado] = useState<string>("")
  const [nombre, setNombre] = useState("")
  const [descripcion, setDescripcion] = useState("")
  const [tipoCalculo, setTipoCalculo] = useState<"fijo" | "por_dia" | "por_articulo">("fijo")
  const [precioUnitario, setPrecioUnitario] = useState("")
  const [cantidad, setCantidad] = useState("1")

  useEffect(() => {
    cargarDatos()
  }, [reservaId])

  const cargarDatos = async () => {
    setLoading(true)
    const [resultExtras, resultTipos] = await Promise.all([
      getExtrasReserva(reservaId),
      getTiposExtras(),
    ])

    if (resultExtras.success) {
      setExtras(resultExtras.data)
    }

    if (resultTipos.success) {
      setTiposExtras(resultTipos.data)
    }

    setLoading(false)
  }

  const calcularDias = () => {
    const inicio = new Date(fechaInicio)
    const fin = new Date(fechaFin)
    const diffTime = Math.abs(fin.getTime() - inicio.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    return Math.max(1, diffDays) // Mínimo 1 día
  }

  const handleSeleccionTipo = (tipoId: string) => {
    setTipoSeleccionado(tipoId)
    
    // Si es personalizado, no prellenar campos
    if (tipoId === "__personalizado__") {
      setTipoSeleccionado("")
      return
    }
    
    const tipo = tiposExtras.find((t) => t.id === tipoId)
    if (tipo) {
      setNombre(tipo.nombre)
      setDescripcion(tipo.descripcion || "")
      setTipoCalculo(tipo.tipo_calculo)
      setPrecioUnitario(tipo.precio_base.toString())

      // Los días los multiplica el servidor: la cantidad son unidades
      setCantidad("1")
    }
  }

  const resetFormulario = () => {
    setTipoSeleccionado("")
    setNombre("")
    setDescripcion("")
    setTipoCalculo("fijo")
    setPrecioUnitario("")
    setCantidad("1")
    setEditando(null)
  }

  const abrirModalNuevo = () => {
    resetFormulario()
    setModalAbierto(true)
  }

  const abrirModalEditar = (extra: ExtraReserva) => {
    setEditando(extra)
    setTipoSeleccionado(extra.tipo_extra_id || "")
    setNombre(extra.nombre)
    setDescripcion(extra.descripcion || "")
    setTipoCalculo(extra.tipo_calculo)
    setPrecioUnitario(extra.precio_unitario.toString())
    setCantidad(extra.cantidad.toString())
    setModalAbierto(true)
  }

  const handleGuardar = async () => {
    if (!nombre || !precioUnitario || !cantidad) {
      avisar("⚠️ Por favor completa todos los campos requeridos")
      return
    }

    const precio = parseFloat(precioUnitario)
    const cant = parseInt(cantidad)

    if (isNaN(precio) || isNaN(cant) || precio < 0 || cant < 1) {
      avisar("⚠️ Precio y cantidad deben ser valores válidos")
      return
    }

    if (editando) {
      // Actualizar
      const resultado = await updateExtraReserva(editando.id, {
        nombre,
        descripcion,
        precio_unitario: precio,
        cantidad: cant,
      })

      if (resultado.success) {
        avisar("✅ Extra actualizado correctamente")
        setModalAbierto(false)
        cargarDatos()
        onUpdate?.()
      } else {
        avisar(`❌ Error: ${resultado.error}`)
      }
    } else {
      // Crear nuevo
      const resultado = await agregarExtraReserva({
        reserva_id: reservaId,
        tipo_extra_id: tipoSeleccionado || undefined,
        nombre,
        descripcion,
        tipo_calculo: tipoCalculo,
        precio_unitario: precio,
        cantidad: cant,
      })

      if (resultado.success) {
        avisar("✅ Extra agregado correctamente")
        setModalAbierto(false)
        resetFormulario()
        cargarDatos()
        onUpdate?.()
      } else {
        avisar(`❌ Error: ${resultado.error}`)
      }
    }
  }

  const handleEliminar = async (id: string) => {
    if (!await confirmar("¿Estás seguro de eliminar este extra?")) return

    const resultado = await eliminarExtraReserva(id)

    if (resultado.success) {
      avisar("✅ Extra eliminado correctamente")
      cargarDatos()
      onUpdate?.()
    } else {
      avisar(`❌ Error: ${resultado.error}`)
    }
  }

  const calcularTotal = () => {
    return extras.reduce((sum, extra) => sum + extra.subtotal, 0)
  }

  if (loading) {
    return <div>Cargando extras...</div>
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <DollarSign className="h-5 w-5" />
          Extras y Servicios Adicionales
        </CardTitle>
        <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
          <DialogTrigger asChild>
            <Button onClick={abrirModalNuevo} size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Agregar Extra
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editando ? "Editar Extra" : "Agregar Extra"}
              </DialogTitle>
              <DialogDescription>
                {editando
                  ? "Modifica los datos del extra"
                  : "Agrega un servicio adicional a la reserva"}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {!editando && (
                <div className="space-y-2">
                  <Label>Tipo de servicio (opcional)</Label>
                  <Select
                    value={tipoSeleccionado}
                    onValueChange={handleSeleccionTipo}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un tipo predefinido" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__personalizado__">Personalizado</SelectItem>
                      {tiposExtras.map((tipo) => (
                        <SelectItem key={tipo.id} value={tipo.id}>
                          {tipo.nombre} - {formatCurrency(tipo.precio_base)}
                          {tipo.tipo_calculo === "por_dia" && " /día"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <Label>Nombre *</Label>
                <Input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej: Transporte - Entrega"
                />
              </div>

              <div className="space-y-2">
                <Label>Descripción</Label>
                <Textarea
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Detalles del servicio"
                  rows={2}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Precio Unitario (€) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={precioUnitario}
                    onChange={(e) => setPrecioUnitario(e.target.value)}
                    placeholder="0.00"
                  />
                </div>

                <div className="space-y-2">
                  <Label>
                    Cantidad *
                    {tipoCalculo === "por_dia" && " (días)"}
                  </Label>
                  <Input
                    type="number"
                    min="1"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                  />
                </div>
              </div>

              {precioUnitario && cantidad && (
                <div className="p-3 bg-muted rounded-md">
                  <p className="text-sm font-medium">
                    Subtotal: {formatCurrency(parseFloat(precioUnitario) * parseInt(cantidad) * (tipoCalculo === "por_dia" ? calcularDias() : 1))}
                    {tipoCalculo === "por_dia" && ` (${calcularDias()} días)`}
                  </p>
                </div>
              )}

              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleGuardar}
                  className="flex-1"
                >
                  {editando ? "Actualizar" : "Agregar"}
                </Button>
                <Button
                  onClick={() => setModalAbierto(false)}
                  variant="outline"
                  className="flex-1"
                >
                  Cancelar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent>
        {extras.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No hay extras agregados. Usa el botón de arriba para agregar servicios adicionales.
          </p>
        ) : (
          <div className="space-y-3">
            {extras.map((extra) => (
              <div
                key={extra.id}
                className="flex items-center justify-between p-3 border rounded-lg"
              >
                <div className="flex-1">
                  <p className="font-medium">{extra.nombre}</p>
                  {extra.descripcion && (
                    <p className="text-sm text-muted-foreground">
                      {extra.descripcion}
                    </p>
                  )}
                  <p className="text-sm mt-1">
                    {formatCurrency(extra.precio_unitario)} x {extra.cantidad}{extra.tipo_calculo === "por_dia" && ` x ${calcularDias()} días`}
                    {extra.tipo_calculo === "por_dia" && " días"}
                    {extra.tipo_calculo === "por_articulo" && " artículos"}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <p className="font-bold text-lg">
                    {formatCurrency(extra.subtotal)}
                  </p>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => abrirModalEditar(extra)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleEliminar(extra.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}

            <div className="pt-3 border-t">
              <div className="flex justify-between items-center font-bold text-lg">
                <span>Total Extras:</span>
                <span className="text-primary">{formatCurrency(calcularTotal())}</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

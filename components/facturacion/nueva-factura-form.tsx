"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Plus, Trash2, Save } from "lucide-react"
import Link from "next/link"
import { getAlbaranes } from "@/app/actions/albaranes-actions"
import { getClientes } from "@/app/actions/clientes-actions"
import { getItemsPedido } from "@/app/actions/pedidos-actions"
import { crearFacturaDesdeAlbaranes } from "@/app/actions/facturacion-actions"

export function NuevaFacturaForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const albaranId = searchParams.get("albaran")

  const [albaranes, setAlbaranes] = useState<any[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [albaranesSeleccionados, setAlbaranesSeleccionados] = useState<string[]>([])
  const [filtroCliente, setFiltroCliente] = useState<string>("")
  const [filtroBusqueda, setFiltroBusqueda] = useState<string>("")

  const [formData, setFormData] = useState({
    numeroFactura: `FAC-2025-${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
    clienteId: "",
    fechaEmision: new Date().toISOString().split("T")[0],
    fechaVencimiento: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    metodoPago: "",
    notas: "",
  })

  const [lineas, setLineas] = useState([
    { articulo: "", descripcion: "", cantidad: 1, precioUnitario: 0, descuento: 0 },
  ])

  useEffect(() => {
    cargarDatos()
  }, [])

  useEffect(() => {
    if (albaranId && albaranes.length > 0) {
      setAlbaranesSeleccionados([albaranId])
    }
  }, [albaranId, albaranes])

  // Cargar líneas de artículos cuando cambian los albaranes seleccionados
  useEffect(() => {
    const cargarLineasDeAlbaranes = async () => {
      if (albaranesSeleccionados.length === 0) {
        setLineas([{ articulo: "", descripcion: "", cantidad: 1, precioUnitario: 0, descuento: 0 }])
        return
      }

      console.log('[NuevaFactura] Cargando líneas de albaranes seleccionados:', albaranesSeleccionados)

      const lineasCargadas: any[] = []

      for (const albaranId of albaranesSeleccionados) {
        const albaran = albaranes.find(a => a.id === albaranId)
        if (!albaran?.pedido_id) continue

        console.log('[NuevaFactura] Cargando items del pedido:', albaran.pedido_id)

        // Obtener items del pedido asociado al albarán
        const result = await getItemsPedido(albaran.pedido_id)
        
        if (result.success && result.data && result.data.length > 0) {
          console.log('[NuevaFactura] Items cargados:', result.data)
          
          result.data.forEach((item: any) => {
            lineasCargadas.push({
              articulo: item.articulo_codigo || '',
              descripcion: item.articulo_nombre || 'Sin descripción',
              cantidad: item.cantidad || 1,
              precioUnitario: item.precio_unitario || 0,
              descuento: 0,
            })
          })
        }
      }

      console.log('[NuevaFactura] Total líneas cargadas:', lineasCargadas)

      if (lineasCargadas.length > 0) {
        setLineas(lineasCargadas)
      } else {
        setLineas([{ articulo: "", descripcion: "", cantidad: 1, precioUnitario: 0, descuento: 0 }])
      }
    }

    cargarLineasDeAlbaranes()
  }, [albaranesSeleccionados, albaranes])

  const cargarDatos = async () => {
    console.log('[NuevaFactura] Iniciando carga de datos...')
    
    // Cargar solo albaranes entregados/recogidos (firmados) pero no facturados
    const resultAlbaranes = await getAlbaranes()

    console.log('[NuevaFactura] Albaranes recibidos:', {
      tipo: typeof resultAlbaranes,
      esArray: Array.isArray(resultAlbaranes),
      cantidad: resultAlbaranes?.length || 0,
      primero: resultAlbaranes?.[0]
    })

    if (resultAlbaranes && Array.isArray(resultAlbaranes)) {
      console.log('[NuevaFactura] Todos los albaranes con detalles:', resultAlbaranes.map(a => ({
        id: a.id,
        numero: a.numero_albaran,
        estado: a.estado,
        tieneCliente: !!a.cliente,
        cliente: a.cliente,
        tienePedido: !!a.pedido,
        pedido: a.pedido
      })))
      
      // Filtrar solo albaranes con estado 'entregado' o 'recogido' que no estén facturados
      const albaranesNoFacturados = resultAlbaranes.filter(
        (a: any) => (a.estado === 'entregado' || a.estado === 'recogido') && a.estado !== 'facturado'
      )
      
      console.log('[NuevaFactura] Albaranes firmados y no facturados:', {
        cantidad: albaranesNoFacturados.length,
        detalles: albaranesNoFacturados.map(a => ({
          numero: a.numero_albaran,
          estado: a.estado,
          cliente: a.cliente?.nombre
        }))
      })
      
      setAlbaranes(albaranesNoFacturados)
      
      // Extraer clientes únicos que tienen albaranes sin facturar
      const clientesConAlbaranes = new Map()
      albaranesNoFacturados.forEach((albaran: any) => {
        console.log('[NuevaFactura] Procesando albarán:', {
          id: albaran.id,
          numero: albaran.numero_albaran,
          pedido_id: albaran.pedido_id,
          pedido: albaran.pedido,
          cliente: albaran.cliente
        })
        
        // Intentar obtener el cliente_id de varias fuentes
        const clienteId = albaran.pedido?.cliente_id || albaran.cliente_id
        
        // Obtener datos del cliente de donde estén disponibles
        let clienteNombre = 'Sin nombre'
        let clienteEmpresa = null
        
        if (albaran.cliente) {
          clienteNombre = albaran.cliente.nombre || clienteNombre
          clienteEmpresa = albaran.cliente.empresa
        } else if (albaran.pedido?.cliente) {
          clienteNombre = albaran.pedido.cliente.nombre || clienteNombre
          clienteEmpresa = albaran.pedido.cliente.empresa
        }
        
        if (clienteId && !clientesConAlbaranes.has(clienteId)) {
          clientesConAlbaranes.set(clienteId, {
            id: clienteId,
            nombre: clienteNombre,
            empresa: clienteEmpresa
          })
        }
      })
      
      const clientesArray = Array.from(clientesConAlbaranes.values())
      console.log('[NuevaFactura] Clientes extraídos:', clientesArray)
      setClientes(clientesArray)
    }
  }

  const handleAlbaranToggle = (albaranId: string) => {
    setAlbaranesSeleccionados(prev => {
      if (prev.includes(albaranId)) {
        return prev.filter(id => id !== albaranId)
      } else {
        return [...prev, albaranId]
      }
    })
  }

  // Cuando cambia el filtro de cliente, actualizar el clienteId del formulario
  const handleFiltroClienteChange = (value: string) => {
    setFiltroCliente(value)
    if (value && value !== "__todos__") {
      setFormData(prev => ({ ...prev, clienteId: value }))
    } else {
      setFormData(prev => ({ ...prev, clienteId: "" }))
    }
  }

  const albaranesSeleccionadosData = albaranes.filter(a => albaranesSeleccionados.includes(a.id))

  // Filtrar albaranes por cliente y búsqueda
  const albaranesFiltrados = albaranes.filter(albaran => {
    // Filtro por cliente
    if (filtroCliente && filtroCliente !== "__todos__" && albaran.pedido?.cliente_id !== filtroCliente) {
      return false
    }
    
    // Filtro por búsqueda (número de albarán, tipo, cliente)
    if (filtroBusqueda) {
      const searchLower = filtroBusqueda.toLowerCase()
      const matchNumero = albaran.numero_albaran?.toLowerCase().includes(searchLower)
      const matchTipo = albaran.tipo?.toLowerCase().includes(searchLower)
      const matchCliente = albaran.cliente?.nombre?.toLowerCase().includes(searchLower) ||
                          albaran.pedido?.cliente?.nombre?.toLowerCase().includes(searchLower)
      
      if (!matchNumero && !matchTipo && !matchCliente) {
        return false
      }
    }
    
    return true
  })

  const agregarLinea = () => {
    setLineas([...lineas, { articulo: "", descripcion: "", cantidad: 1, precioUnitario: 0, descuento: 0 }])
  }

  const eliminarLinea = (index: number) => {
    setLineas(lineas.filter((_, i) => i !== index))
  }

  const actualizarLinea = (index: number, campo: string, valor: any) => {
    const nuevasLineas = [...lineas]
    nuevasLineas[index] = { ...nuevasLineas[index], [campo]: valor }
    setLineas(nuevasLineas)
  }

  const calcularSubtotal = (linea: any) => {
    const subtotal = linea.cantidad * linea.precioUnitario
    return subtotal - (subtotal * linea.descuento) / 100
  }

  const calcularTotales = () => {
    const subtotal = lineas.reduce((sum, linea) => sum + calcularSubtotal(linea), 0)
    const iva = subtotal * 0.21
    const total = subtotal + iva
    return { subtotal, iva, total }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (albaranesSeleccionados.length === 0) {
      alert("Debes seleccionar al menos un albarán para facturar")
      return
    }

    if (!formData.clienteId) {
      alert("Debes seleccionar un cliente")
      return
    }

    if (lineas.length === 0 || lineas.every(l => !l.descripcion)) {
      alert("Debes tener al menos una línea de factura con descripción")
      return
    }
    
    console.log("[NuevaFactura] Creando factura:", { 
      formData, 
      lineas,
      albaranesIds: albaranesSeleccionados 
    })

    try {
      const resultado = await crearFacturaDesdeAlbaranes({
        numeroFactura: formData.numeroFactura,
        clienteId: formData.clienteId,
        albaranesIds: albaranesSeleccionados,
        fechaEmision: formData.fechaEmision,
        fechaVencimiento: formData.fechaVencimiento,
        metodoPago: formData.metodoPago,
        notas: formData.notas,
        lineas: lineas.filter(l => l.descripcion), // Solo líneas con descripción
      })

      if (resultado.success) {
        alert(resultado.message || "Factura creada exitosamente")
        router.push("/facturacion")
      } else {
        alert("Error al crear factura: " + (resultado.error || "Error desconocido"))
      }
    } catch (error) {
      console.error("[NuevaFactura] Error:", error)
      alert("Error al crear la factura")
    }
  }

  const totales = calcularTotales()

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/facturacion">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Volver
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold">Nueva Factura</h1>
            <p className="text-muted-foreground mt-1">
              {albaranesSeleccionados.length > 0
                ? `Facturando ${albaranesSeleccionados.length} albarán(es) seleccionado(s)`
                : "Selecciona los albaranes a facturar"}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información General</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="numeroFactura">Número de Factura</Label>
                <Input
                  id="numeroFactura"
                  value={formData.numeroFactura}
                  onChange={(e) => setFormData({ ...formData, numeroFactura: e.target.value })}
                  required
                />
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
              <div>
                <Label htmlFor="fechaVencimiento">Fecha de Vencimiento</Label>
                <Input
                  id="fechaVencimiento"
                  type="date"
                  value={formData.fechaVencimiento}
                  onChange={(e) => setFormData({ ...formData, fechaVencimiento: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <Label>Albaranes a Facturar</Label>
                <p className="text-xs text-muted-foreground mt-1 mb-3">
                  Selecciona uno o varios albaranes para incluir en esta factura
                </p>
                
                {/* FILTROS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <Label htmlFor="filtroCliente">Seleccionar Cliente</Label>
                    <Select value={filtroCliente} onValueChange={handleFiltroClienteChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Todos los clientes" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__todos__">Todos los clientes</SelectItem>
                        {clientes.map((cliente) => (
                          <SelectItem key={cliente.id} value={cliente.id}>
                            {cliente.nombre} {cliente.empresa ? `- ${cliente.empresa}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      Solo clientes con albaranes sin facturar
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="filtroBusqueda">Buscar Albarán</Label>
                    <Input
                      id="filtroBusqueda"
                      placeholder="Buscar por número, tipo..."
                      value={filtroBusqueda}
                      onChange={(e) => setFiltroBusqueda(e.target.value)}
                      className="w-full"
                    />
                  </div>
                </div>
                
                <div className="border rounded-lg p-4 max-h-[400px] overflow-y-auto space-y-2">
                  {albaranesFiltrados.length === 0 ? (
                    <div className="text-sm text-muted-foreground space-y-2">
                      {albaranes.length === 0 ? (
                        <>
                          <p className="font-medium">No hay albaranes disponibles para facturar</p>
                          <p className="text-xs">Los albaranes deben estar en estado <Badge variant="outline">entregado</Badge> o <Badge variant="outline">recogido</Badge> (firmados) para poder facturarse.</p>
                          <p className="text-xs">Los albaranes en estado <Badge variant="secondary">pendiente</Badge> no se pueden facturar hasta que se firmen.</p>
                        </>
                      ) : (
                        <p>No se encontraron albaranes con los filtros aplicados</p>
                      )}
                    </div>
                  ) : (
                    albaranesFiltrados.map((albaran) => (
                      <div
                        key={albaran.id}
                        className="flex items-start space-x-3 p-3 hover:bg-gray-50 rounded-lg border"
                      >
                        <Checkbox
                          id={`albaran-${albaran.id}`}
                          checked={albaranesSeleccionados.includes(albaran.id)}
                          onCheckedChange={() => handleAlbaranToggle(albaran.id)}
                        />
                        <label
                          htmlFor={`albaran-${albaran.id}`}
                          className="flex-1 cursor-pointer"
                        >
                          <div className="font-medium">{albaran.numero_albaran}</div>
                          <div className="text-sm text-muted-foreground">
                            <Badge className={albaran.tipo === 'entrega' ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'}>
                              {albaran.tipo === 'entrega' ? 'Entrega' : 'Recogida'}
                            </Badge>
                            {' • '}
                            {albaran.cliente?.nombre || albaran.pedido?.cliente?.nombre || 'Sin cliente'}
                            {albaran.fecha_emision && ` • ${new Date(albaran.fecha_emision).toLocaleDateString('es-ES')}`}
                          </div>
                        </label>
                      </div>
                    ))
                  )}
                </div>
                
                {albaranesSeleccionadosData.length > 0 && (
                  <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <h4 className="font-medium text-sm mb-2">Resumen de selección:</h4>
                    <ul className="text-sm space-y-1">
                      {albaranesSeleccionadosData.map((albaran) => (
                        <li key={albaran.id} className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {albaran.numero_albaran}
                          </Badge>
                          <span className="text-muted-foreground">{albaran.tipo === 'entrega' ? 'Entrega' : 'Recogida'}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="metodoPago">Método de Pago</Label>
                <Select
                  value={formData.metodoPago}
                  onValueChange={(value) => setFormData({ ...formData, metodoPago: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar método" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transferencia">Transferencia Bancaria</SelectItem>
                    <SelectItem value="tarjeta">Tarjeta de Crédito</SelectItem>
                    <SelectItem value="efectivo">Efectivo</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="notas">Notas</Label>
              <Textarea
                id="notas"
                value={formData.notas}
                onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                placeholder="Notas adicionales para la factura..."
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Líneas de Factura</CardTitle>
              <Button type="button" variant="outline" size="sm" onClick={agregarLinea}>
                <Plus className="w-4 h-4 mr-2" />
                Agregar Línea
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {lineas.map((linea, index) => (
              <div key={index} className="p-4 border rounded-lg space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium">Línea {index + 1}</h4>
                  {lineas.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => eliminarLinea(index)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  <div className="md:col-span-2">
                    <Label>Descripción</Label>
                    <Input
                      value={linea.descripcion}
                      onChange={(e) => actualizarLinea(index, "descripcion", e.target.value)}
                      placeholder="Descripción del artículo"
                      required
                    />
                  </div>
                  <div>
                    <Label>Cantidad</Label>
                    <Input
                      type="number"
                      min="1"
                      value={linea.cantidad}
                      onChange={(e) => actualizarLinea(index, "cantidad", Number.parseInt(e.target.value) || 1)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Precio Unitario (€)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={linea.precioUnitario}
                      onChange={(e) => actualizarLinea(index, "precioUnitario", Number.parseFloat(e.target.value) || 0)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Descuento (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={linea.descuento}
                      onChange={(e) => actualizarLinea(index, "descuento", Number.parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <div className="text-right">
                    <p className="text-sm text-muted-foreground">Subtotal</p>
                    <p className="text-lg font-bold">€{calcularSubtotal(linea).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resumen</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between text-lg">
                <span>Subtotal:</span>
                <span className="font-medium">€{totales.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-lg">
                <span>IVA (21%):</span>
                <span className="font-medium">€{totales.iva.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-2xl font-bold pt-3 border-t">
                <span>Total:</span>
                <span className="text-primary">€{totales.total.toFixed(2)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => router.push("/facturacion")}>
            Cancelar
          </Button>
          <Button type="submit">
            <Save className="w-4 h-4 mr-2" />
            Crear Factura
          </Button>
        </div>
      </form>
    </div>
  )
}

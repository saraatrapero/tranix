"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import type React from "react"
import { Suspense } from "react"
import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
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
import { getSubalbaranesParaFacturar } from "@/app/actions/albaranes-actions"
import { getClientes } from "@/app/actions/clientes-actions"
import { getItemsPedido } from "@/app/actions/pedidos-actions"
import { crearFacturaDesdeAlbaranes } from "@/app/actions/facturacion-actions"
import { getIvaCliente } from "@/app/actions/clientes-actions"
import { cuotaIva, etiquetaIva } from "@/lib/iva"

// Mapeo de iconos para tipos de servicio
const servicioInfo: Record<string, { icon: string; label: string; color: string }> = {
  limpieza: { icon: "🧹", label: "Limpieza", color: "bg-blue-50 text-blue-700 border-blue-200" },
  transporte_ida: { icon: "🚚", label: "Transporte Ida", color: "bg-purple-50 text-purple-700 border-purple-200" },
  transporte_vuelta: { icon: "🚚", label: "Transporte Vuelta", color: "bg-purple-50 text-purple-700 border-purple-200" },
  montaje: { icon: "🔧", label: "Montaje", color: "bg-green-50 text-green-700 border-green-200" },
  desmontaje: { icon: "🔧", label: "Desmontaje", color: "bg-orange-50 text-orange-700 border-orange-200" },
  personal: { icon: "👷", label: "Personal", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  seguro: { icon: "🛡️", label: "Seguro", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  entrega: { icon: "📦", label: "Entrega", color: "bg-gray-50 text-gray-700 border-gray-200" },
  recogida: { icon: "🔄", label: "Recogida", color: "bg-gray-50 text-gray-700 border-gray-200" },
}

function NuevaFacturaFormContent() {
  const router = useRouter()
  const volver = useVolver("/facturacion")
  const searchParams = useSearchParams()
  const albaranId = searchParams.get("albaran")

  const [subalbaranes, setSubalbaranes] = useState<any[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [subalbaranesSeleccionados, setSubalbaranesSeleccionados] = useState<string[]>([])
  const [filtroCliente, setFiltroCliente] = useState<string>("")
  const [filtroBusqueda, setFiltroBusqueda] = useState<string>("")
  const [agrupadosPorPadre, setAgrupadosPorPadre] = useState<Map<string, any[]>>(new Map())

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
    if (albaranId && subalbaranes.length > 0) {
      setSubalbaranesSeleccionados([albaranId])
    }
  }, [albaranId, subalbaranes])

  // Agrupar subalbaranes por padre cuando cambien
  useEffect(() => {
    const agrupados = new Map<string, any[]>()
    
    subalbaranes.forEach(sub => {
      const padreId = sub.albaran_padre_id || 'sin-padre'
      if (!agrupados.has(padreId)) {
        agrupados.set(padreId, [])
      }
      agrupados.get(padreId)!.push(sub)
    })
    
    setAgrupadosPorPadre(agrupados)
  }, [subalbaranes])

  // Cargar líneas de artículos cuando cambian los albaranes seleccionados
  useEffect(() => {
    const cargarLineasDeAlbaranes = async () => {
      if (subalbaranesSeleccionados.length === 0) {
        setLineas([{ articulo: "", descripcion: "", cantidad: 1, precioUnitario: 0, descuento: 0 }])
        return
      }

      logger.log('[NuevaFactura] Cargando líneas de albaranes seleccionados:', subalbaranesSeleccionados)

      const lineasCargadas: any[] = []
      const pedidosYaProcesados = new Set<string>()

      for (const albaranId of subalbaranesSeleccionados) {
        const albaran = subalbaranes.find(s => s.id === albaranId)
        if (!albaran) continue

        const pedidoId = albaran.pedido?.id || albaran.pedido_id
        
        // Cargar items del pedido si no se han procesado ya
        if (pedidoId && !pedidosYaProcesados.has(pedidoId)) {
          pedidosYaProcesados.add(pedidoId)
          
          try {
            const itemsResult = await getItemsPedido(pedidoId)
            if (itemsResult.success && itemsResult.data && itemsResult.data.length > 0) {
              for (const item of itemsResult.data) {
                lineasCargadas.push({
                  articulo: (item as any).articulo_id || '',
                  descripcion: item.articulo_nombre || (item as any).descripcion || 'Artículo',
                  cantidad: item.cantidad || 1,
                  precioUnitario: item.precio_unitario || 0,
                  descuento: 0,
                })
              }
            }
          } catch (error) {
            console.error('[NuevaFactura] Error cargando items del pedido:', pedidoId, error)
          }
        }

        // Añadir línea por el tipo de albarán (entrega/recogida/limpieza)
        const tipoAlbaran = albaran.tipo_servicio || albaran.tipo
        const info = servicioInfo[tipoAlbaran] || { 
          icon: "📋", 
          label: tipoAlbaran || "Servicio", 
          color: "" 
        }
        
        // Solo añadir servicio si tiene tipo
        if (tipoAlbaran) {
          lineasCargadas.push({
            articulo: '',
            descripcion: `${info.icon} ${info.label} - Albarán ${albaran.numero_albaran || ''}${albaran.numero_limpieza ? ' #' + albaran.numero_limpieza : ''}`,
            cantidad: 1,
            precioUnitario: 0, // El usuario puede especificar el precio del servicio
            descuento: 0,
          })
        }
      }

      logger.log('[NuevaFactura] Total líneas cargadas:', lineasCargadas.length)

      if (lineasCargadas.length > 0) {
        setLineas(lineasCargadas)
      } else {
        setLineas([{ articulo: "", descripcion: "", cantidad: 1, precioUnitario: 0, descuento: 0 }])
      }
    }

    cargarLineasDeAlbaranes()
  }, [subalbaranesSeleccionados, subalbaranes])

  const cargarDatos = async () => {
    logger.log('[NuevaFactura] Iniciando carga de subalbaranes...')
    
    // Cargar solo subalbaranes firmados y no facturados
    const resultSubalbaranes = await getSubalbaranesParaFacturar()

    logger.log('[NuevaFactura] Subalbaranes recibidos:', {
      tipo: typeof resultSubalbaranes,
      esArray: Array.isArray(resultSubalbaranes),
      cantidad: resultSubalbaranes?.length || 0,
    })

    if (resultSubalbaranes && Array.isArray(resultSubalbaranes)) {
      logger.log('[NuevaFactura] Todos los subalbaranes disponibles:', resultSubalbaranes.length)
      
      setSubalbaranes(resultSubalbaranes)
      
      // Extraer clientes únicos que tienen subalbaranes sin facturar
      const clientesConSubalbaranes = new Map()
      resultSubalbaranes.forEach((subalbaran: any) => {
        const clienteId = subalbaran.pedido?.cliente_id
        
        if (clienteId && !clientesConSubalbaranes.has(clienteId)) {
          clientesConSubalbaranes.set(clienteId, {
            id: clienteId,
            nombre: subalbaran.cliente?.nombre || 'Sin nombre',
            empresa: subalbaran.cliente?.empresa
          })
        }
      })
      
      const clientesArray = Array.from(clientesConSubalbaranes.values())
      logger.log('[NuevaFactura] Clientes extraídos:', clientesArray)
      setClientes(clientesArray)
    }
  }

  const handleSubalbaranToggle = (subalbaranId: string) => {
    setSubalbaranesSeleccionados(prev => {
      if (prev.includes(subalbaranId)) {
        return prev.filter(id => id !== subalbaranId)
      } else {
        return [...prev, subalbaranId]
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

  const subalbaranesSeleccionadosData = subalbaranes.filter(s => subalbaranesSeleccionados.includes(s.id))

  // Filtrar subalbaranes por cliente y búsqueda
  const subalbaranesFiltrados = subalbaranes.filter(subalbaran => {
    // Filtro por cliente
    if (filtroCliente && filtroCliente !== "__todos__" && subalbaran.pedido?.cliente_id !== filtroCliente) {
      return false
    }
    
    // Filtro por búsqueda
    if (filtroBusqueda) {
      const searchLower = filtroBusqueda.toLowerCase()
      const matchNumero = subalbaran.numero_albaran?.toLowerCase().includes(searchLower)
      const matchTipo = (subalbaran.tipo_servicio || subalbaran.tipo)?.toLowerCase().includes(searchLower)
      const matchCliente = subalbaran.cliente?.nombre?.toLowerCase().includes(searchLower)
      const matchPadre = subalbaran.albaran_padre?.numero_albaran?.toLowerCase().includes(searchLower)
      
      if (!matchNumero && !matchTipo && !matchCliente && !matchPadre) {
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

  // IVA del cliente elegido (21 % por defecto)
  const [tipoIva, setTipoIva] = useState(21)
  useEffect(() => {
    if (!formData.clienteId) return setTipoIva(21)
    getIvaCliente(formData.clienteId).then((r) => setTipoIva(r.tipo)).catch(() => setTipoIva(21))
  }, [formData.clienteId])

  const calcularTotales = () => {
    const subtotal = lineas.reduce((sum, linea) => sum + calcularSubtotal(linea), 0)
    const iva = cuotaIva(subtotal, tipoIva)
    const total = subtotal + iva
    return { subtotal, iva, total }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (subalbaranesSeleccionados.length === 0) {
      avisar("Debes seleccionar al menos un servicio (subalbaran) para facturar")
      return
    }

    if (!formData.clienteId) {
      avisar("Debes seleccionar un cliente")
      return
    }

    if (lineas.length === 0 || lineas.every(l => !l.descripcion)) {
      avisar("Debes tener al menos una línea de factura con descripción")
      return
    }
    
    logger.log("[NuevaFactura] Creando factura:", { 
      formData, 
      lineas,
      subalbaranesIds: subalbaranesSeleccionados 
    })

    try {
      const resultado = await crearFacturaDesdeAlbaranes({
        numeroFactura: formData.numeroFactura,
        clienteId: formData.clienteId,
        albaranesIds: subalbaranesSeleccionados, // Ahora son IDs de subalbaranes
        fechaEmision: formData.fechaEmision,
        fechaVencimiento: formData.fechaVencimiento,
        metodoPago: formData.metodoPago,
        notas: formData.notas,
        lineas: lineas.filter(l => l.descripcion), // Solo líneas con descripción
      })

      if (resultado.success) {
        avisar(resultado.message || "Factura creada exitosamente")
        volver()
      } else {
        avisar("Error al crear factura: " + (resultado.error || "Error desconocido"))
      }
    } catch (error) {
      console.error("[NuevaFactura] Error:", error)
      avisar("Error al crear la factura")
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
              {subalbaranesSeleccionados.length > 0
                ? `Facturando ${subalbaranesSeleccionados.length} servicio(s) seleccionado(s)`
                : "Selecciona los servicios a facturar"}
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
                <Label>Servicios a Facturar</Label>
                <p className="text-xs text-muted-foreground mt-1 mb-3">
                  Selecciona uno o varios servicios (subalbaranes firmados) para incluir en esta factura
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
                      Solo clientes con servicios firmados y sin facturar
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="filtroBusqueda">Buscar Servicio</Label>
                    <Input
                      id="filtroBusqueda"
                      placeholder="Buscar por número, tipo de servicio..."
                      value={filtroBusqueda}
                      onChange={(e) => setFiltroBusqueda(e.target.value)}
                      className="w-full"
                    />
                  </div>
                </div>
                
                <div className="border rounded-lg p-4 max-h-[500px] overflow-y-auto space-y-3">
                  {subalbaranesFiltrados.length === 0 ? (
                    <div className="text-sm text-muted-foreground space-y-2">
                      {subalbaranes.length === 0 ? (
                        <>
                          <p className="font-medium">No hay servicios disponibles para facturar</p>
                          <p className="text-xs">Los servicios (subalbaranes) deben estar <Badge variant="outline">firmados</Badge> para poder facturarse.</p>
                          <p className="text-xs">Los servicios <Badge variant="secondary">pendientes</Badge> no se pueden facturar hasta que se firmen.</p>
                        </>
                      ) : (
                        <p>No se encontraron servicios con los filtros aplicados</p>
                      )}
                    </div>
                  ) : (
                    // Agrupar subalbaranes por padre
                    (() => {
                      const grupos = new Map<string, any[]>()
                      subalbaranesFiltrados.forEach(sub => {
                        const padreKey = sub.albaran_padre_id || 'sin-padre'
                        if (!grupos.has(padreKey)) {
                          grupos.set(padreKey, [])
                        }
                        grupos.get(padreKey)!.push(sub)
                      })
                      
                      return Array.from(grupos.entries()).map(([padreId, subs]) => {
                        const primerSub = subs[0]
                        const padre = primerSub.albaran_padre
                        
                        return (
                          <div key={padreId} className="border rounded-lg p-3 space-y-2 bg-gray-50">
                            {/* Cabecera del grupo (albarán padre) */}
                            <div className="font-medium text-sm text-gray-700 flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">
                                {padre?.numero_albaran || 'Albarán'} ({padre?.tipo === 'entrega' ? '📦 Entrega' : padre?.tipo === 'limpieza' ? '🧹 Limpieza' : '🔄 Recogida'})
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {subs.length} servicio{subs.length > 1 ? 's' : ''}
                              </span>
                            </div>
                            
                            {/* Albaranes del grupo */}
                            <div className="space-y-2 ml-4">
                              {subs.map((subalbaran) => {
                                const tipoAlbaran = subalbaran.tipo_servicio || subalbaran.tipo
                                const info = servicioInfo[tipoAlbaran] || { 
                                  icon: "📋", 
                                  label: tipoAlbaran || "Servicio", 
                                  color: "" 
                                }
                                
                                return (
                                  <div
                                    key={subalbaran.id}
                                    className="flex items-start space-x-3 p-3 hover:bg-white rounded-lg border bg-white"
                                  >
                                    <Checkbox
                                      id={`subalbaran-${subalbaran.id}`}
                                      checked={subalbaranesSeleccionados.includes(subalbaran.id)}
                                      onCheckedChange={() => handleSubalbaranToggle(subalbaran.id)}
                                    />
                                    <label
                                      htmlFor={`subalbaran-${subalbaran.id}`}
                                      className="flex-1 cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2">
                                        <span className="font-medium text-sm">{subalbaran.numero_albaran}</span>
                                        <Badge className={info.color} variant="outline">
                                          {info.icon} {info.label}
                                          {subalbaran.numero_limpieza ? ` #${subalbaran.numero_limpieza}` : ''}
                                        </Badge>
                                      </div>
                                      <div className="text-xs text-muted-foreground mt-1">
                                        {subalbaran.cliente?.nombre || 'Sin cliente'}
                                        {subalbaran.fecha_entrega && ` • ${new Date(subalbaran.fecha_entrega).toLocaleDateString('es-ES')}`}
                                      </div>
                                    </label>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })
                    })()
                  )}
                </div>
                
                {subalbaranesSeleccionadosData.length > 0 && (
                  <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <h4 className="font-medium text-sm mb-2">Resumen de selección:</h4>
                    <ul className="text-sm space-y-1">
                      {subalbaranesSeleccionadosData.map((sub) => {
                        const tipoAlbaran = sub.tipo_servicio || sub.tipo
                        const info = servicioInfo[tipoAlbaran] || { icon: "📋", label: tipoAlbaran || "Servicio" }
                        return (
                          <li key={sub.id} className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">
                              {sub.numero_albaran}
                            </Badge>
                            <span className="text-muted-foreground">
                              {info.icon} {info.label}
                              {sub.numero_limpieza ? ` #${sub.numero_limpieza}` : ''}
                            </span>
                          </li>
                        )
                      })}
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
                <span>{etiquetaIva(tipoIva)}:</span>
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
          <Button type="button" variant="outline" onClick={() => volver()}>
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

// Wrapper con Suspense para useSearchParams
export function NuevaFacturaForm() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    }>
      <NuevaFacturaFormContent />
    </Suspense>
  )
}

"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import type React from "react"
import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { DireccionAutocomplete } from "@/components/ui/direccion-autocomplete"
import { ArrowLeft, Save } from "lucide-react"
import Link from "next/link"
import { getClientesConPedidosConfirmados } from "@/app/actions/clientes-actions"
import { getUsuariosPorRol } from "@/app/actions/admin-usuarios-actions"
import { getPedidos } from "@/app/actions/pedidos-actions"
import { getItemsPedido, getExtrasPedido } from "@/app/actions/pedidos-actions"
import { createAlbaran } from "@/app/actions/albaranes-actions"

export function NuevoAlbaranForm({ albaranId, isEditing }: { albaranId?: string; isEditing?: boolean } = {}) {
  const router = useRouter()
  const volver = useVolver("/facturacion")

  const [formData, setFormData] = useState(() => ({
    numeroAlbaran: `ALB-2025-${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
    clienteId: "",
    pedidosIds: [] as string[],
    tipo: "entrega",
    fechaEmision: new Date().toISOString().split("T")[0],
    fechaEntrega: "",
    limpiezasSinFecha: false,
    direccionEntrega: "",
    responsableEntrega: "",
    observaciones: "",
  }))
  const [clientes, setClientes] = useState<any[]>([])
  const [conductores, setConductores] = useState<any[]>([])
  const [pedidosPendientes, setPedidosPendientes] = useState<any[]>([])
  const [articulosResumen, setArticulosResumen] = useState<any[]>([])
  const [extrasResumen, setExtrasResumen] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [dataLoaded, setDataLoaded] = useState(false)

  useEffect(() => {
    if (dataLoaded) return // Evitar múltiples ejecuciones

    const loadData = async () => {
      const startTime = performance.now()
      logger.log('[NuevoAlbaran] Iniciando carga de datos...')

      try {
        // Cargar datos iniciales en paralelo pero con un solo cliente por tipo
        const [resultClientes, resultConductores] = await Promise.all([
          getClientesConPedidosConfirmados(),
          getUsuariosPorRol("conductor")
        ])

        const afterParallelTime = performance.now()
        logger.log(`[NuevoAlbaran] Consultas paralelas completadas en ${(afterParallelTime - startTime).toFixed(2)}ms`)

        logger.log('[NuevoAlbaran] Resultados obtenidos:', {
          clientes: resultClientes.success ? resultClientes.data?.length : 'error',
          conductores: resultConductores.success ? resultConductores.data?.length : 'error'
        })

        if (resultClientes.success && resultClientes.data) {
          setClientes(resultClientes.data)
          logger.log("Clientes con pedidos confirmados:", resultClientes.data.length)
        } else {
          console.error('[NuevoAlbaran] Error cargando clientes:', resultClientes.error)
        }

        if (resultConductores.success && resultConductores.data) {
          setConductores(resultConductores.data)
          logger.log("Conductores cargados:", resultConductores.data.length)
        } else {
          console.error('[NuevoAlbaran] Error cargando conductores:', resultConductores.error)
        }

        const endTime = performance.now()
        logger.log(`[NuevoAlbaran] Carga inicial completada en ${(endTime - startTime).toFixed(2)}ms`)
      } catch (error) {
        console.error("[NuevoAlbaran] Error en carga inicial:", error)
      } finally {
        // Asegurar que loading se desactive incluso si hay errores
        setLoading(false)
        setDataLoaded(true)
        logger.log('[NuevoAlbaran] Loading desactivado')
      }
    }

    loadData()
  }, [dataLoaded])

  // Cargar pedidos pendientes cuando se selecciona un cliente
  useEffect(() => {
    const loadPedidosPendientes = async () => {
      if (!formData.clienteId) {
        setPedidosPendientes([])
        return
      }

      try {
        const resultPedidos = await getPedidos()
        if (resultPedidos.success && resultPedidos.data) {
          // Filtrar solo pedidos confirmados del cliente que NO tengan albaranes ya creados
          const pedidosDelCliente = resultPedidos.data.filter(
            (p: any) => {
              const esDelCliente = p.cliente_id === formData.clienteId
              const estaConfirmado = p.estado === 'confirmado'
              // Verificar si ya tiene albaranes (excluir si tiene)
              const tieneAlbaranes = p.albaranes && p.albaranes.length > 0
              return esDelCliente && estaConfirmado && !tieneAlbaranes
            }
          )
          setPedidosPendientes(pedidosDelCliente)
          logger.log("Pedidos pendientes del cliente (sin albaranes):", pedidosDelCliente.length)
        }
      } catch (error) {
        console.error("Error cargando pedidos:", error)
      }
    }
    loadPedidosPendientes()
  }, [formData.clienteId])

  // Cargar artículos y extras de los pedidos seleccionados (para mostrar resumen)
  useEffect(() => {
    const cargarArticulosYExtras = async () => {
      if (formData.pedidosIds.length === 0) {
        setArticulosResumen([])
        setExtrasResumen([])
        return
      }

      const startTime = performance.now()
      logger.log('[nuevo-albaran] Cargando artículos y extras para pedidos:', formData.pedidosIds)

      try {
        // Cargar artículos y extras en paralelo para todos los pedidos
        const [resultadosArticulos, resultadosExtras] = await Promise.all([
          // Cargar todos los artículos de todos los pedidos en una sola consulta
          Promise.all(formData.pedidosIds.map(pedidoId => getItemsPedido(pedidoId))),
          // Cargar todos los extras de todos los pedidos en una sola consulta
          Promise.all(formData.pedidosIds.map(pedidoId => getExtrasPedido(pedidoId)))
        ])

        const afterQueriesTime = performance.now()
        logger.log(`[nuevo-albaran] Consultas completadas en ${(afterQueriesTime - startTime).toFixed(2)}ms`)

        // Procesar resultados de artículos
        const todosArticulos = []
        for (const resultado of resultadosArticulos) {
          if (resultado.success && resultado.data) {
            todosArticulos.push(...resultado.data)
          } else {
            console.error('[nuevo-albaran] Error cargando items de un pedido')
          }
        }

        // Procesar resultados de extras
        const todosExtras = []
        for (const resultado of resultadosExtras) {
          if (resultado.success && resultado.data) {
            todosExtras.push(...resultado.data)
          } else {
            console.error('[nuevo-albaran] Error cargando extras de un pedido')
          }
        }

        logger.log('[nuevo-albaran] Total artículos cargados:', todosArticulos.length)
        logger.log('[nuevo-albaran] Total extras cargados:', todosExtras.length)
        setArticulosResumen(todosArticulos)
        setExtrasResumen(todosExtras)

        const endTime = performance.now()
        logger.log(`[nuevo-albaran] Procesamiento completado en ${(endTime - startTime).toFixed(2)}ms`)
      } catch (error) {
        console.error('[nuevo-albaran] Error general cargando artículos y extras:', error)
        setArticulosResumen([])
        setExtrasResumen([])
      }
    }

    cargarArticulosYExtras()
  }, [formData.pedidosIds])

  const handlePedidoToggle = (pedidoId: string) => {
    setFormData((prev) => {
      const nuevosIds = prev.pedidosIds.includes(pedidoId)
        ? prev.pedidosIds.filter((id) => id !== pedidoId)
        : [...prev.pedidosIds, pedidoId]
      
      // Auto-rellenar dirección del primer pedido seleccionado
      let direccion = prev.direccionEntrega
      
      // Si se selecciona un nuevo pedido y no hay dirección, auto-rellenar
      if (nuevosIds.length > 0) {
        const primerPedido = pedidosPendientes.find((p) => p.id === nuevosIds[0])
        logger.log('[nuevo-albaran] Pedido encontrado:', primerPedido)
        
        // Solo auto-rellenar si la dirección está vacía
        if (primerPedido && !prev.direccionEntrega) {
          // Intentar construir dirección desde campos del pedido
          const partesDireccion = [
            primerPedido.calle,
            primerPedido.codigo_postal,
            primerPedido.ciudad
          ].filter(Boolean)
          
          if (partesDireccion.length > 0) {
            direccion = partesDireccion.join(', ')
          } else if (primerPedido.ubicacion_entrega) {
            // Fallback a ubicacion_entrega si existe
            direccion = primerPedido.ubicacion_entrega
          } else if (primerPedido.ubicacion) {
            // Fallback a ubicacion si existe
            direccion = primerPedido.ubicacion
          } else if (primerPedido.usuarios) {
            // Fallback a dirección del cliente asociado al pedido
            const cliente = primerPedido.usuarios
            const partesDireccionCliente = [
              cliente.calle,
              cliente.codigo_postal,
              cliente.ciudad
            ].filter(Boolean)
            if (partesDireccionCliente.length > 0) {
              direccion = partesDireccionCliente.join(', ')
            }
          }
          
          logger.log('[nuevo-albaran] Dirección auto-rellenada:', direccion)
        }
      }
      
      return {
        ...prev,
        pedidosIds: nuevosIds,
        direccionEntrega: direccion,
      }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.clienteId) {
      avisar("Por favor selecciona un cliente")
      return
    }

    if (formData.pedidosIds.length === 0) {
      avisar("Por favor selecciona al menos un pedido")
      return
    }

    try {
      logger.log("Creando albaranes para pedidos:", formData.pedidosIds)

      // Crear albaranes para cada pedido seleccionado
      const resultados = []
    
    for (const pedidoId of formData.pedidosIds) {
      // Buscar el pedido para obtener sus datos
      const pedido = pedidosPendientes.find((p) => p.id === pedidoId)
      
      if (!pedido) {
        console.error(`Pedido ${pedidoId} no encontrado`)
        continue
      }

      // Obtener extras del pedido para determinar limpiezas
      const resultadoExtras = await getExtrasPedido(pedidoId)
      const extrasPedido = resultadoExtras.success ? resultadoExtras.data || [] : []
      
      const limpiezas = extrasPedido.filter((extra: any) => {
        const nombreMatch = extra.nombre?.toLowerCase().includes('limpieza')
        const tipoMatch = extra.tipo_extra?.toLowerCase().includes('limpieza')
        const descripcionMatch = extra.descripcion?.toLowerCase().includes('limpieza')
        return nombreMatch || tipoMatch || descripcionMatch
      })

      // Crear albarán de ENTREGA
      const resultEntrega = await createAlbaran({
        numero_albaran: `${formData.numeroAlbaran}-E`,
        pedido_id: pedidoId,
        tipo: "entrega",
        fecha_emision: formData.fechaEmision,
        fecha_entrega: pedido.fecha_inicio || formData.fechaEntrega,
        direccion_entrega: formData.direccionEntrega,
        responsable_entrega: formData.responsableEntrega,
        observaciones: formData.observaciones,
        estado: "pendiente",
      })
      
      if (!resultEntrega.success) {
        console.error(`Error creando albarán de entrega para pedido ${pedidoId}:`, resultEntrega.error)
      } else {
        logger.log(`Albarán de entrega creado:`, resultEntrega.data)
      }
      
      resultados.push(resultEntrega)

      // Crear albarán de RECOGIDA
      const resultRecogida = await createAlbaran({
        numero_albaran: `${formData.numeroAlbaran}-R`,
        pedido_id: pedidoId,
        tipo: "recogida",
        fecha_emision: formData.fechaEmision,
        fecha_entrega: pedido.fecha_fin || formData.fechaEntrega,
        direccion_entrega: formData.direccionEntrega,
        responsable_entrega: formData.responsableEntrega,
        observaciones: formData.observaciones,
        estado: "pendiente",
      })
      
      if (!resultRecogida.success) {
        console.error(`Error creando albarán de recogida para pedido ${pedidoId}:`, resultRecogida.error)
      } else {
        logger.log(`Albarán de recogida creado:`, resultRecogida.data)
      }
      
      resultados.push(resultRecogida)

      // Crear albaranes de LIMPIEZA (uno por cada unidad de limpieza del pedido)
      // Si hay un extra de limpieza con cantidad 10, se crean 10 albaranes
      let contadorLimpieza = 1
      for (const limpieza of limpiezas) {
        const cantidadLimpiezas = limpieza.cantidad || 1
        
        for (let i = 0; i < cantidadLimpiezas; i++) {
          const resultLimpieza = await createAlbaran({
            numero_albaran: `${formData.numeroAlbaran}-L${contadorLimpieza}`,
            pedido_id: pedidoId,
            tipo: "limpieza",
            fecha_emision: formData.fechaEmision,
            fecha_entrega: pedido.fecha_fin || formData.fechaEntrega,
            fecha_pendiente: formData.limpiezasSinFecha,
            direccion_entrega: formData.direccionEntrega,
            responsable_entrega: formData.responsableEntrega,
            observaciones: `Limpieza ${contadorLimpieza}: ${limpieza.nombre || 'Limpieza post-evento'}${formData.observaciones ? ' - ' + formData.observaciones : ''}`.trim(),
            estado: "pendiente",
          })
          
          if (!resultLimpieza.success) {
            console.error(`Error creando albarán de limpieza L${contadorLimpieza} para pedido ${pedidoId}:`, resultLimpieza.error)
          } else {
            logger.log(`Albarán de limpieza L${contadorLimpieza} creado:`, resultLimpieza.data)
          }
          
          resultados.push(resultLimpieza)
          contadorLimpieza++
        }
      }

      // Calcular total de limpiezas creadas
      const totalLimpiezas = limpiezas.reduce((sum: number, l: any) => sum + (l.cantidad || 1), 0)
      logger.log(`Pedido ${pedidoId} completado: 1 entrega + 1 recogida + ${totalLimpiezas} limpiezas`)
    }

    const exitosos = resultados.filter(r => r.success).length
    const fallidos = resultados.filter(r => !r.success).length
    
    if (exitosos > 0) {
      avisar(`Se crearon ${exitosos} albaranes correctamente (entrega, recogida y limpiezas si existen)${fallidos > 0 ? `, ${fallidos} fallaron` : ''}`)
      volver()
    } else {
      avisar(`Error al crear los albaranes`)
    }
  } catch (error) {
    console.error("Error al crear albaranes:", error)
    avisar("Error al crear los albaranes")
  }
}

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando datos del formulario...</p>
          </div>
        </div>
      </div>
    )
  }

  logger.log('[NuevoAlbaran] Renderizando formulario completo, clientes:', clientes.length, 'conductores:', conductores.length)

  // Asegurar que formData esté disponible antes de renderizar
  if (!formData) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Inicializando formulario...</p>
          </div>
        </div>
      </div>
    )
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
            <p className="text-muted-foreground mt-1">
              Se crearán automáticamente albaranes de entrega, recogida y limpiezas (si existen en el pedido)
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información General</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Por cada pedido seleccionado se crearán albaranes de entrega, recogida y limpiezas (si existen)
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="numeroAlbaran">Número de Albarán Base</Label>
                <Input
                  id="numeroAlbaran"
                  value={formData.numeroAlbaran}
                  onChange={(e) => setFormData(prev => ({ ...prev, numeroAlbaran: e.target.value }))}
                  required
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Se añadirán sufijos automáticos: -1, -2, -3, etc.
                </p>
              </div>
              <div>
                <Label htmlFor="fechaEmision">Fecha de Emisión</Label>
                <Input
                  id="fechaEmision"
                  type="date"
                  value={formData.fechaEmision}
                  onChange={(e) => setFormData(prev => ({ ...prev, fechaEmision: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="clienteId">Cliente *</Label>
                <Select
                  value={formData.clienteId}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, clienteId: value, pedidosIds: [] }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={loading ? "Cargando..." : "Seleccionar cliente"} />
                  </SelectTrigger>
                  <SelectContent>
                    {clientes.map((cliente) => (
                      <SelectItem key={cliente.id} value={cliente.id}>
                        {cliente.nombre} {cliente.apellidos} {cliente.empresa ? `- ${cliente.empresa}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  Primero selecciona el cliente para ver sus pedidos pendientes
                </p>
              </div>
            </div>

            {formData.clienteId && (
              <div>
                <Label>Pedidos Confirmados del Cliente (Selecciona uno o varios) *</Label>
                <div className="border rounded-lg p-4 space-y-2 max-h-60 overflow-y-auto">
                  {pedidosPendientes.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No hay pedidos confirmados para este cliente
                    </p>
                  ) : (
                    pedidosPendientes.map((pedido) => (
                      <div key={pedido.id} className="flex items-center space-x-3 p-2 hover:bg-muted rounded">
                        <Checkbox
                          id={`pedido-${pedido.id}`}
                          checked={formData.pedidosIds.includes(pedido.id)}
                          onCheckedChange={() => handlePedidoToggle(pedido.id)}
                        />
                        <label
                          htmlFor={`pedido-${pedido.id}`}
                          className="flex-1 text-sm cursor-pointer"
                        >
                          <span className="font-medium">{pedido.numero_pedido}</span>
                          {pedido.fecha_inicio && ` - Entrega: ${new Date(pedido.fecha_inicio).toLocaleDateString('es-ES')}`}
                        </label>
                      </div>
                    ))
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Los pedidos seleccionados cambiarán a estado "En Servicio"
                </p>
              </div>
            )}

            {formData.pedidosIds.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-semibold text-blue-900 mb-3">Albaranes que se crearán:</h4>
                <div className="space-y-3">
                  {formData.pedidosIds.map((pedidoId) => {
                    const pedido = pedidosPendientes.find((p) => p.id === pedidoId)
                    if (!pedido) return null
                    
                    // Calcular limpiezas para este pedido desde extrasResumen
                    const limpiezasDelPedido = extrasResumen.filter((extra: any) => {
                      if (extra.pedido_id !== pedidoId) return false
                      const nombreMatch = extra.nombre?.toLowerCase().includes('limpieza')
                      const tipoMatch = extra.tipo_extra?.toLowerCase().includes('limpieza')
                      const descripcionMatch = extra.descripcion?.toLowerCase().includes('limpieza')
                      return nombreMatch || tipoMatch || descripcionMatch
                    })
                    const totalLimpiezas = limpiezasDelPedido.reduce((sum: number, l: any) => sum + (l.cantidad || 1), 0)
                    
                    return (
                      <div key={pedidoId} className="border-l-4 border-blue-400 pl-3 py-2 bg-white rounded">
                        <p className="font-semibold text-blue-900 mb-2">{pedido.numero_pedido}</p>
                        <div className="space-y-1 text-sm">
                          <div className="flex items-center gap-2">
                            <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded font-medium">📦 ENTREGA</span>
                            <span className="text-gray-700">
                              {pedido.fecha_inicio ? new Date(pedido.fecha_inicio).toLocaleDateString('es-ES', { 
                                weekday: 'short', 
                                year: 'numeric', 
                                month: 'short', 
                                day: 'numeric' 
                              }) : 'Fecha no disponible'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="bg-orange-100 text-orange-800 px-2 py-0.5 rounded font-medium">🔄 RECOGIDA</span>
                            <span className="text-gray-700">
                              {pedido.fecha_fin ? new Date(pedido.fecha_fin).toLocaleDateString('es-ES', { 
                                weekday: 'short', 
                                year: 'numeric', 
                                month: 'short', 
                                day: 'numeric' 
                              }) : 'Fecha no disponible'}
                            </span>
                          </div>
                          {totalLimpiezas > 0 && (
                            <div className="flex items-center gap-2">
                              <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-medium">🧹 LIMPIEZA</span>
                              <span className="text-gray-700">
                                {totalLimpiezas} {totalLimpiezas === 1 ? 'albarán' : 'albaranes'} de limpieza
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-3 pt-3 border-t border-blue-200">
                  {(() => {
                    // Calcular total de limpiezas de todos los pedidos seleccionados
                    const totalLimpiezasGlobal = extrasResumen
                      .filter((extra: any) => {
                        if (!formData.pedidosIds.includes(extra.pedido_id)) return false
                        const nombreMatch = extra.nombre?.toLowerCase().includes('limpieza')
                        const tipoMatch = extra.tipo_extra?.toLowerCase().includes('limpieza')
                        const descripcionMatch = extra.descripcion?.toLowerCase().includes('limpieza')
                        return nombreMatch || tipoMatch || descripcionMatch
                      })
                      .reduce((sum: number, l: any) => sum + (l.cantidad || 1), 0)
                    
                    const totalAlbaranes = (formData.pedidosIds.length * 2) + totalLimpiezasGlobal
                    
                    return (
                      <p className="text-sm font-semibold text-blue-900">
                        Total: {totalAlbaranes} albaranes 
                        <span className="text-blue-700 font-normal">
                          ({formData.pedidosIds.length} entrega + {formData.pedidosIds.length} recogida
                          {totalLimpiezasGlobal > 0 && ` + ${totalLimpiezasGlobal} limpieza`})
                        </span>
                      </p>
                    )
                  })()}
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="direccionEntrega">Dirección de Entrega</Label>
              <DireccionAutocomplete
                value={formData.direccionEntrega}
                onChange={(v) => setFormData(prev => ({ ...prev, direccionEntrega: v }))}
                onSelect={(d) => setFormData(prev => ({ ...prev, direccionEntrega: [d.calle, [d.codigo_postal, d.ciudad].filter(Boolean).join(" ")].filter(Boolean).join(", ") }))}
                placeholder="Escribe calle y número para buscar..."
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={formData.limpiezasSinFecha} onChange={(e) => setFormData(prev => ({ ...prev, limpiezasSinFecha: e.target.checked }))} />
              Limpiezas sin fecha definida (la pondré más adelante en Servicios)
            </label>

            <div>
              <Label htmlFor="responsableEntrega">Responsable de Entrega (Conductor)</Label>
              <Select
                value={formData.responsableEntrega}
                onValueChange={(value) => setFormData(prev => ({ ...prev, responsableEntrega: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder={loading ? "Cargando conductores..." : conductores.length === 0 ? "No hay conductores disponibles" : "Seleccionar conductor"} />
                </SelectTrigger>
                <SelectContent>
                  {conductores.length === 0 ? (
                    <SelectItem value="no-conductores" disabled>
                      No hay conductores registrados
                    </SelectItem>
                  ) : (
                    conductores.map((conductor) => (
                      <SelectItem key={conductor.id} value={conductor.id}>
                        {conductor.full_name || conductor.nombre 
                          ? (conductor.full_name || `${conductor.nombre} ${conductor.apellidos || ''}`.trim())
                          : conductor.email || conductor.id}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {conductores.length === 0 && !loading && (
                <p className="text-xs text-amber-600 mt-1">
                  No hay conductores registrados. Añade conductores en Administración → Usuarios con rol "conductor".
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="observaciones">Observaciones</Label>
              <Textarea
                id="observaciones"
                value={formData.observaciones}
                onChange={(e) => setFormData(prev => ({ ...prev, observaciones: e.target.value }))}
                placeholder="Observaciones adicionales..."
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resumen de Artículos y Servicios</CardTitle>
          </CardHeader>
          <CardContent>
            {formData.pedidosIds.length === 0 ? (
              <p className="text-sm text-muted-foreground">Selecciona uno o más pedidos para ver los artículos y servicios</p>
            ) : (articulosResumen.length === 0 && extrasResumen.length === 0) ? (
              <p className="text-sm text-muted-foreground">Cargando artículos y servicios...</p>
            ) : (
              <div className="space-y-4">
                {articulosResumen.length > 0 && (
                  <div>
                    <h4 className="font-medium text-sm mb-2">Artículos ({articulosResumen.length})</h4>
                    <div className="space-y-2">
                      {articulosResumen.map((item, index) => (
                        <div key={index} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                          <div className="flex-1">
                            <p className="font-medium text-sm">{item.articulo_nombre}</p>
                            <p className="text-xs text-muted-foreground">
                              Código: {item.articulo_codigo || 'N/A'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-sm">x{item.cantidad}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {extrasResumen.length > 0 && (
                  <div>
                    <h4 className="font-medium text-sm mb-2">Servicios Adicionales ({extrasResumen.length})</h4>
                    <div className="space-y-2">
                      {extrasResumen.map((extra, index) => (
                        <div key={index} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                          <div className="flex-1">
                            <p className="font-medium text-sm">{extra.nombre}</p>
                            <p className="text-xs text-muted-foreground">
                              Tipo: {extra.tipo_calculo} | Cantidad: {extra.cantidad}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-sm">{extra.subtotal ? `€${extra.subtotal}` : 'N/A'}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t">
                  <div className="flex justify-between items-center">
                    <span className="font-medium">Total artículos:</span>
                    <span className="font-bold">{articulosResumen.length}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-medium">Total servicios:</span>
                    <span className="font-bold">{extrasResumen.length}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm text-muted-foreground">
                    <span>Pedidos seleccionados:</span>
                    <span>{formData.pedidosIds.length}</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => volver()}>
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

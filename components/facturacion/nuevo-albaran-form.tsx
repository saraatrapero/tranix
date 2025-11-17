"use client"

import type React from "react"
import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Save } from "lucide-react"
import Link from "next/link"
import { getClientesConPedidosConfirmados } from "@/app/actions/clientes-actions"
import { getUsuariosPorRol } from "@/app/actions/admin-usuarios-actions"

export function NuevoAlbaranForm({ albaranId, isEditing }: { albaranId?: string; isEditing?: boolean } = {}) {
  const router = useRouter()

  const [formData, setFormData] = useState(() => ({
    numeroAlbaran: `ALB-2025-${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
    clienteId: "",
    fechaEmision: new Date().toISOString().split("T")[0],
  }))
  const [clientes, setClientes] = useState<any[]>([])
  const [conductores, setConductores] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [dataLoaded, setDataLoaded] = useState(false)

  useEffect(() => {
    if (dataLoaded) return // Evitar múltiples ejecuciones

    const loadData = async () => {
      try {
        console.log('[NuevoAlbaran] Iniciando carga de datos...')

        // Cargar datos iniciales en paralelo pero con un solo cliente por tipo
        const [resultClientes, resultConductores] = await Promise.all([
          getClientesConPedidosConfirmados(),
          getUsuariosPorRol("conductor")
        ])

        console.log('[NuevoAlbaran] Resultados obtenidos:', {
          clientes: resultClientes.success ? resultClientes.data?.length : 'error',
          conductores: resultConductores.success ? resultConductores.data?.length : 'error'
        })

        if (resultClientes.success && resultClientes.data) {
          setClientes(resultClientes.data)
          console.log("Clientes con pedidos confirmados:", resultClientes.data.length)
        } else {
          console.error('[NuevoAlbaran] Error cargando clientes:', resultClientes.error)
        }

        if (resultConductores.success && resultConductores.data) {
          setConductores(resultConductores.data)
          console.log("Conductores cargados:", resultConductores.data.length)
        } else {
          console.error('[NuevoAlbaran] Error cargando conductores:', resultConductores.error)
        }

        console.log('[NuevoAlbaran] Carga inicial completada')
      } catch (error) {
        console.error("[NuevoAlbaran] Error en carga inicial:", error)
      } finally {
        // Asegurar que loading se desactive incluso si hay errores
        setLoading(false)
        setDataLoaded(true)
        console.log('[NuevoAlbaran] Loading desactivado')
      }
    }

    loadData()
  }, [dataLoaded])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    console.log('Formulario enviado:', formData)
    alert('Formulario enviado (versión simplificada)')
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

  console.log('[NuevoAlbaran] Renderizando formulario simplificado, clientes:', clientes.length, 'conductores:', conductores.length)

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
            <h1 className="text-3xl font-bold">Nuevo Albarán (Simplificado)</h1>
            <p className="text-muted-foreground mt-1">
              Versión de prueba con funcionalidad básica
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información Básica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="numeroAlbaran">Número de Albarán</Label>
                <Input
                  id="numeroAlbaran"
                  value={formData?.numeroAlbaran || ""}
                  onChange={(e) => setFormData(prev => ({ ...prev, numeroAlbaran: e.target.value }))}
                  required
                />
              </div>
              <div>
                <Label htmlFor="fechaEmision">Fecha de Emisión</Label>
                <Input
                  id="fechaEmision"
                  type="date"
                  value={formData?.fechaEmision || ""}
                  onChange={(e) => setFormData(prev => ({ ...prev, fechaEmision: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div>
              <Label>Clientes disponibles: {clientes.length}</Label>
              <p className="text-sm text-muted-foreground">Conductores disponibles: {conductores.length}</p>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => router.push("/facturacion")}>
            Cancelar
          </Button>
          <Button type="submit">
            <Save className="w-4 h-4 mr-2" />
            Probar Formulario
          </Button>
        </div>
      </form>
    </div>
  )
}

  // Actualizar dirección cuando se seleccionan pedidos
  useEffect(() => {
    if (formData.pedidosIds.length > 0) {
      const primerPedido = pedidosPendientes.find((p) => p.id === formData.pedidosIds[0])
      if (primerPedido) {
        setFormData((prev) => ({
          ...prev,
          fechaEntrega: primerPedido.fecha_inicio || "",
          // Dejar el campo de dirección vacío por defecto
          direccionEntrega: "",
        }))
      }
    }
  }, [formData.pedidosIds, pedidosPendientes])

  // Cargar artículos y extras de los pedidos seleccionados (para mostrar resumen)
  useEffect(() => {
    const cargarArticulosYExtras = async () => {
      if (formData.pedidosIds.length === 0) {
        setArticulosResumen([])
        setExtrasResumen([])
        return
      }

      console.log('[nuevo-albaran] Cargando artículos y extras para pedidos:', formData.pedidosIds)
      const todosArticulos = []
      const todosExtras = []
      
      for (const pedidoId of formData.pedidosIds) {
        // Cargar artículos
        const resultadoArticulos = await getItemsPedido(pedidoId)
        if (resultadoArticulos.success && resultadoArticulos.data) {
          console.log(`[nuevo-albaran] Items cargados para pedido ${pedidoId}:`, resultadoArticulos.data.length)
          todosArticulos.push(...resultadoArticulos.data)
        } else {
          console.error(`[nuevo-albaran] Error cargando items del pedido ${pedidoId}`)
        }

        // Cargar extras
        const resultadoExtras = await getExtrasPedido(pedidoId)
        if (resultadoExtras.success && resultadoExtras.data) {
          console.log(`[nuevo-albaran] Extras cargados para pedido ${pedidoId}:`, resultadoExtras.data.length)
          todosExtras.push(...resultadoExtras.data)
        } else {
          console.error(`[nuevo-albaran] Error cargando extras del pedido ${pedidoId}`)
        }
      }
      
      console.log('[nuevo-albaran] Total artículos cargados:', todosArticulos.length)
      console.log('[nuevo-albaran] Total extras cargados:', todosExtras.length)
      setArticulosResumen(todosArticulos)
      setExtrasResumen(todosExtras)
    }

    cargarArticulosYExtras()
  }, [formData.pedidosIds])

  // Cargar datos del albarán si está en modo edición
  useEffect(() => {
    if (isEditingMode && editingAlbaranId) {
      const loadAlbaranData = async () => {
        try {
          console.log('[EditarAlbaran] Cargando datos del albarán:', editingAlbaranId)
          const result = await getAlbaranDetalle(editingAlbaranId)
          
          if (result.success && result.data) {
            const albaran = result.data
            console.log('[EditarAlbaran] Datos cargados:', albaran)
            
            // Cargar datos del albarán en el formulario
            setFormData({
              numeroAlbaran: albaran.numero_albaran || `ALB-2025-${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
              clienteId: albaran.pedido?.cliente_id || "",
              pedidosIds: albaran.pedido_id ? [albaran.pedido_id] : [],
              tipo: albaran.tipo || "entrega",
              fechaEmision: albaran.fecha_emision ? new Date(albaran.fecha_emision).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
              fechaEntrega: albaran.fecha_entrega ? new Date(albaran.fecha_entrega).toISOString().split("T")[0] : "",
              direccionEntrega: albaran.direccion_entrega || "",
              responsableEntrega: albaran.responsable_entrega || "",
              observaciones: albaran.observaciones || "",
            })
            
            // Si hay pedido, cargar sus datos
            if (albaran.pedido_id) {
              const pedidosData = [{
                id: albaran.pedido_id,
                numero_pedido: albaran.pedido?.numero_pedido,
                fecha_inicio: albaran.pedido?.fecha_inicio,
                fecha_fin: albaran.pedido?.fecha_fin,
                cliente_id: albaran.pedido?.cliente_id,
                calle: albaran.pedido?.calle,
                codigo_postal: albaran.pedido?.codigo_postal,
                ciudad: albaran.pedido?.ciudad,
              }]
              setPedidosPendientes(pedidosData)

              // Cargar artículos y extras del pedido inmediatamente
              console.log('[EditarAlbaran] Cargando artículos y extras del pedido:', albaran.pedido_id)
              const resultadoArticulos = await getItemsPedido(albaran.pedido_id)
              if (resultadoArticulos.success && resultadoArticulos.data) {
                console.log('[EditarAlbaran] Artículos cargados:', resultadoArticulos.data.length)
                setArticulosResumen(resultadoArticulos.data)
              }

              const resultadoExtras = await getExtrasPedido(albaran.pedido_id)
              if (resultadoExtras.success && resultadoExtras.data) {
                console.log('[EditarAlbaran] Extras cargados:', resultadoExtras.data.length)
                setExtrasResumen(resultadoExtras.data)
              }
            }
          } else {
            console.error('[EditarAlbaran] Error cargando albarán:', result.error)
            alert('Error al cargar los datos del albarán')
          }
        } catch (error) {
          console.error('[EditarAlbaran] Error:', error)
          alert('Error al cargar el albarán')
        } finally {
          setLoading(false)
        }
      }
      
      loadAlbaranData()
    } else {
      setLoading(false)
    }
  }, [isEditingMode, editingAlbaranId])

  const handlePedidoToggle = (pedidoId: string) => {
    setFormData((prev) => ({
      ...prev,
      pedidosIds: prev.pedidosIds.includes(pedidoId)
        ? prev.pedidosIds.filter((id) => id !== pedidoId)
        : [...prev.pedidosIds, pedidoId],
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.clienteId) {
      alert("Por favor selecciona un cliente")
      return
    }

    if (formData.pedidosIds.length === 0) {
      alert("Por favor selecciona al menos un pedido")
      return
    }

    try {
      if (isEditingMode && editingAlbaranId) {
        // MODO EDICIÓN: Actualizar albarán existente
        console.log("Actualizando albarán:", editingAlbaranId, formData)
        
        const result = await updateAlbaran(editingAlbaranId, {
          numero_albaran: formData.numeroAlbaran,
          tipo: formData.tipo,
          fecha_emision: formData.fechaEmision,
          fecha_entrega: formData.fechaEntrega,
          direccion_entrega: formData.direccionEntrega,
          responsable_entrega: formData.responsableEntrega,
          observaciones: formData.observaciones,
          estado: "pendiente", // O el estado actual
        })

        if (result.success) {
          console.log("Albarán actualizado exitosamente:", result.data)
          alert("Albarán actualizado correctamente")
          router.push("/facturacion")
        } else {
          console.error("Error actualizando albarán:", result.error)
          alert(`Error al actualizar el albarán: ${result.error}`)
        }
      } else {
        // MODO CREACIÓN: Crear nuevos albaranes
        console.log("Creando albaranes completos (entrega, recogida y limpieza) para múltiples pedidos:", {
          cliente: formData.clienteId,
          pedidos: formData.pedidosIds,
        })

        // Crear albaranes completos (entrega, recogida y limpieza) por cada pedido seleccionado
        const resultados = []
        let contadorAlbaran = 1
      
      for (const pedidoId of formData.pedidosIds) {
        // Buscar el pedido para obtener sus datos
        const pedido = pedidosPendientes.find((p) => p.id === pedidoId)
        
        if (!pedido) {
          console.error(`Pedido ${pedidoId} no encontrado`)
          continue
        }

        // Obtener extras del pedido para determinar limpiezas
        console.log(`[NuevoAlbaran] Obteniendo extras para pedido ${pedidoId}...`)
        const resultadoExtras = await getExtrasPedido(pedidoId)
        console.log(`[NuevoAlbaran] Resultado getExtrasPedido:`, resultadoExtras)
        
        const extrasPedido = resultadoExtras.success ? resultadoExtras.data || [] : []
        console.log(`[NuevoAlbaran] Todos los extras del pedido ${pedidoId}:`, extrasPedido.map(e => ({ nombre: e.nombre, tipo: e.tipo_extra, descripcion: e.descripcion })))
        
        const limpiezas = extrasPedido.filter((extra: any) => {
          const nombreMatch = extra.nombre?.toLowerCase().includes('limpieza')
          const tipoMatch = extra.tipo_extra?.toLowerCase().includes('limpieza')
          const descripcionMatch = extra.descripcion?.toLowerCase().includes('limpieza')
          console.log(`[NuevoAlbaran] Extra "${extra.nombre}" tipo "${extra.tipo_extra}" desc "${extra.descripcion}" - matches: nombre=${nombreMatch}, tipo=${tipoMatch}, desc=${descripcionMatch}`)
          return nombreMatch || tipoMatch || descripcionMatch
        })
        
        console.log(`[NuevoAlbaran] Pedido ${pedidoId} tiene ${limpiezas.length} limpiezas:`, limpiezas.map(l => ({ nombre: l.nombre, tipo: l.tipo_extra })))

        // Crear albarán de ENTREGA
        const resultEntrega = await createAlbaran({
          numero_albaran: `${formData.numeroAlbaran}-${contadorAlbaran}`,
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
          console.log(`[NuevoAlbaran] Albarán de entrega creado:`, resultEntrega.data)
        }
        
        resultados.push(resultEntrega)
        contadorAlbaran++

        // Crear albarán de RECOGIDA
        const resultRecogida = await createAlbaran({
          numero_albaran: `${formData.numeroAlbaran}-${contadorAlbaran}`,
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
          console.log(`[NuevoAlbaran] Albarán de recogida creado:`, resultRecogida.data)
        }
        
        resultados.push(resultRecogida)
        contadorAlbaran++

        // Crear albaranes de LIMPIEZA (uno por cada limpieza del pedido)
        console.log(`[NuevoAlbaran] Creando ${limpiezas.length} albaranes de limpieza para pedido ${pedidoId}`)
        for (let i = 0; i < limpiezas.length; i++) {
          try {
            const limpieza = limpiezas[i]
            console.log(`[NuevoAlbaran] Creando limpieza ${i + 1}/${limpiezas.length}: ${limpieza.nombre}`)
            
            const resultLimpieza = await createAlbaran({
              numero_albaran: `${formData.numeroAlbaran}-${contadorAlbaran}`,
              pedido_id: pedidoId,
              tipo: "limpieza",
              fecha_emision: formData.fechaEmision,
              fecha_entrega: pedido.fecha_fin || formData.fechaEntrega, // Usar fecha_fin para limpieza
              direccion_entrega: formData.direccionEntrega,
              responsable_entrega: formData.responsableEntrega,
              observaciones: `Limpieza: ${limpieza.nombre || 'Limpieza post-evento'} - ${formData.observaciones}`.trim(),
              estado: "pendiente",
            })
            
            console.log(`[NuevoAlbaran] Resultado limpieza ${i + 1}:`, resultLimpieza)
            
            if (!resultLimpieza.success) {
              console.error(`Error creando albarán de limpieza ${i + 1} para pedido ${pedidoId}:`, resultLimpieza.error)
            } else {
              console.log(`[NuevoAlbaran] Albarán de limpieza ${i + 1} creado exitosamente:`, resultLimpieza.data)
            }
            
            resultados.push(resultLimpieza)
            contadorAlbaran++
          } catch (error) {
            console.error(`[NuevoAlbaran] Error en bucle de limpieza ${i + 1}:`, error)
          }
        }

        console.log(`[NuevoAlbaran] Pedido ${pedidoId} completado: 1 entrega + 1 recogida + ${limpiezas.length} limpiezas`)
        
        // Mostrar resumen de lo creado para este pedido
        const resumenPedido = `Pedido ${pedido.numero_reserva || pedidoId}: 1 entrega, 1 recogida, ${limpiezas.length} limpiezas`
        console.log(`[NuevoAlbaran] Resumen: ${resumenPedido}`)
      }

      const exitosos = resultados.filter(r => r.success).length
      const fallidos = resultados.filter(r => !r.success)
      // No podemos calcular totalEsperados fijo ya que depende de las limpiezas de cada pedido
      const totalEsperados = resultados.length
      
      console.log(`Resultados: ${exitosos} exitosos, ${fallidos.length} fallidos de ${totalEsperados} totales`)
      
      if (fallidos.length > 0) {
        console.error('Errores encontrados:', fallidos.map(f => f.error))
      }
      
      if (exitosos > 0) {
        console.log(`${exitosos} albarán(es) creado(s) exitosamente (entrega, recogida y limpiezas si existen)`)
        alert(`Se crearon ${exitosos} albaranes correctamente (entrega, recogida y limpiezas si existen)${fallidos.length > 0 ? `, ${fallidos.length} fallaron` : ''}`)
        router.push("/facturacion")
      } else {
        console.error("Ningún albarán se creó exitosamente")
        const errores = fallidos.map(f => f.error).join(', ')
        alert(`Error al crear los albaranes: ${errores}`)
      }
    } catch (error) {
      console.error("Error al crear albaranes:", error)
      alert("Error al crear los albaranes")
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

  console.log('[NuevoAlbaran] Renderizando formulario principal, clientes:', clientes.length, 'conductores:', conductores.length)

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
            <h1 className="text-3xl font-bold">{isEditingMode ? 'Editar Albarán' : 'Nuevo Albarán'}</h1>
            <p className="text-muted-foreground mt-1">
              {isEditingMode 
                ? 'Modifica los datos del albarán seleccionado'
                : 'Se crearán automáticamente albaranes de entrega, recogida y limpiezas (solo si existen en el pedido)'
              }
            </p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/facturacion">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Volver
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold">{isEditingMode ? 'Editar Albarán' : 'Nuevo Albarán'}</h1>
            <p className="text-muted-foreground mt-1">
              {isEditingMode 
                ? 'Modifica los datos del albarán seleccionado'
                : 'Se crearán automáticamente albaranes de entrega, recogida y limpiezas (solo si existen en el pedido)'
              }
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información General</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Por cada pedido seleccionado se crearán 2 albaranes: uno de entrega y otro de recogida
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="numeroAlbaran">Número de Albarán Base</Label>
                <Input
                  id="numeroAlbaran"
                  value={formData.numeroAlbaran}
                  onChange={(e) => setFormData({ ...formData, numeroAlbaran: e.target.value })}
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
                  onChange={(e) => setFormData({ ...formData, fechaEmision: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="clienteId">Cliente *</Label>
                <Select
                  value={formData.clienteId}
                  onValueChange={(value) => setFormData({ ...formData, clienteId: value, pedidosIds: [] })}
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
                          {pedido.articulos && ` - ${pedido.articulos.length} artículo(s)`}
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
                <h4 className="font-semibold text-blue-900 mb-3">� Albaranes que se crearán:</h4>
                <div className="space-y-3">
                  {formData.pedidosIds.map((pedidoId) => {
                    const pedido = pedidosPendientes.find((p) => p.id === pedidoId)
                    if (!pedido) return null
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
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-3 pt-3 border-t border-blue-200">
                  <p className="text-sm font-semibold text-blue-900">
                    Total: {formData.pedidosIds.length * 2} albaranes 
                    <span className="text-blue-700 font-normal">
                      ({formData.pedidosIds.length} de entrega + {formData.pedidosIds.length} de recogida)
                    </span>
                  </p>
                </div>
              </div>
            )}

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
                      {conductor.nombre && conductor.apellidos 
                        ? `${conductor.nombre} ${conductor.apellidos} (${conductor.username})`
                        : conductor.username || conductor.email}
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
            <CardTitle>Resumen de Artículos y Servicios</CardTitle>
          </CardHeader>
          <CardContent>
            {formData.pedidosIds.length === 0 ? (
              <p className="text-sm text-muted-foreground">Selecciona uno o más pedidos para ver los artículos y servicios</p>
            ) : (articulosResumen.length === 0 && extrasResumen.length === 0) ? (
              <p className="text-sm text-muted-foreground">Cargando artículos y servicios...</p>
            ) : (
              <div className="space-y-4">
                {/* Artículos */}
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

                {/* Extras */}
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
                            <p className="font-medium text-sm">{formatCurrency(extra.subtotal)}</p>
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

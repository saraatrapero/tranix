"use client"
import { logger } from "@/lib/logger"

import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Edit, Trash2, Eye, Calendar, MapPin, User, Euro, Phone, Search, Filter, X, FileText } from "lucide-react"
import { useRouter } from "next/navigation"
import { getPedidos } from "@/app/actions/pedidos-actions"
import { formatCurrency } from "@/lib/utils"
import { FamiliaSeccion } from "@/components/articulos/familia-seccion"
import { agruparPorCliente, type OrdenAgrupacion } from "@/lib/agrupar-clientes"
import { OrdenSelector } from "@/components/comunes/orden-selector"
import { confirmar } from "@/lib/confirmar"
import { tipoDesdeImportes } from "@/lib/iva"

const statusColors = {
  pendiente: "bg-yellow-100 text-yellow-800",
  pendiente_pago_anticipado: "bg-orange-100 text-orange-800",
  confirmado: "bg-blue-100 text-blue-800",
  reservado: "bg-purple-100 text-purple-800",
  en_servicio: "bg-green-100 text-green-800",
  completado: "bg-gray-100 text-gray-800",
  cancelado: "bg-red-100 text-red-800",
}

const statusLabels = {
  pendiente: "Pendiente",
  pendiente_pago_anticipado: "Pendiente de Pago",
  confirmado: "Confirmado",
  reservado: "Reservado",
  en_servicio: "En Servicio",
  completado: "Completado",
  cancelado: "Cancelado",
}

export function PedidosList() {
  const router = useRouter()
  const [pedidos, setPedidos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [orden, setOrden] = useState<OrdenAgrupacion>("cliente-az")
  const [desplegados, setDesplegados] = useState<Set<string>>(new Set())
  const alternar = (clave: string) =>
    setDesplegados((prev) => {
      const n = new Set(prev)
      n.has(clave) ? n.delete(clave) : n.add(clave)
      return n
    })

  const [mostrarFiltros, setMostrarFiltros] = useState(false)
  const [filtros, setFiltros] = useState({
    busqueda: "",
    estado: "todos",
    fechaDesde: "",
    fechaHasta: "",
    cliente: "",
  })

  useEffect(() => {
    const cargarPedidos = async () => {
      setLoading(true)
      const result = await getPedidos()
      if (result.success) {
        setPedidos(result.data)
      }
      setLoading(false)
    }
    cargarPedidos()
  }, [])

  // Calcular total de un pedido (ya incluye IVA y extras)
  const calcularTotalPedido = (pedido: any) => {
    // Si el pedido ya tiene total calculado (que incluye IVA y extras), usarlo
    if (pedido.total && pedido.total > 0) {
      return pedido.total
    }

    // Si no hay total calculado, calcularlo manualmente como fallback
    if (!pedido.items_pedido || pedido.items_pedido.length === 0) {
      return 0
    }

    // Calcular días de alquiler
    const fechaInicio = pedido.fecha_inicio || pedido.fechaRecogida || pedido.fecha_pedido
    const fechaFin = pedido.fecha_fin || pedido.fechaDevolucion

    let subtotal = 0

    if (!fechaInicio || !fechaFin) {
      // Pedido simple sin alquiler
      subtotal = pedido.items_pedido.reduce((sum: number, item: any) => {
        return sum + (item.cantidad * item.precio_unitario)
      }, 0)
    } else {
      // Pedido con alquiler
      const dias = Math.ceil(
        (new Date(fechaFin).getTime() - new Date(fechaInicio).getTime())
        / (1000 * 60 * 60 * 24)
      )

      subtotal = pedido.items_pedido.reduce((sum: number, item: any) => {
        return sum + (item.cantidad * item.precio_unitario * dias)
      }, 0)
    }

    // Sumar extras
    const totalExtras = (pedido.extras_pedido || []).reduce((sum: number, extra: any) => {
      return sum + (extra.subtotal || 0)
    }, 0)

    subtotal += totalExtras

    // Aplicar IVA (el del pedido si ya está calculado; si no, el general)
    const tipo = Number(pedido.subtotal) > 0 ? tipoDesdeImportes(Number(pedido.subtotal), Number(pedido.iva || 0)) : 21
    return subtotal * (1 + tipo / 100)
  }

  const pedidosFiltrados = pedidos.filter((pedido) => {
    // Filtro por búsqueda general
    if (filtros.busqueda) {
      const busquedaLower = filtros.busqueda.toLowerCase()
      const coincide =
        (pedido.id || '').toLowerCase().includes(busquedaLower) ||
        (pedido.numero_pedido || pedido.numeroPedido || '').toLowerCase().includes(busquedaLower) ||
        (pedido.cliente_nombre || pedido.cliente || '').toLowerCase().includes(busquedaLower) ||
        (pedido.cliente_empresa || pedido.empresa || '').toLowerCase().includes(busquedaLower) ||
        (pedido.cliente_telefono || pedido.telefono || '').includes(busquedaLower)
      if (!coincide) return false
    }

    // Filtro por estado
    if (filtros.estado !== "todos" && pedido.estado !== filtros.estado) {
      return false
    }

    // Filtro por fecha desde
    const fechaPedido = pedido.fecha_inicio || pedido.fecha_pedido || pedido.fechaRecogida
    if (filtros.fechaDesde && fechaPedido < filtros.fechaDesde) {
      return false
    }

    // Filtro por fecha hasta
    if (filtros.fechaHasta && fechaPedido > filtros.fechaHasta) {
      return false
    }

    // Filtro por cliente
    const nombreCliente = pedido.cliente_nombre || pedido.cliente || ''
    if (filtros.cliente && !nombreCliente.toLowerCase().includes(filtros.cliente.toLowerCase())) {
      return false
    }

    return true
  })

  const limpiarFiltros = () => {
    setFiltros({
      busqueda: "",
      estado: "todos",
      fechaDesde: "",
      fechaHasta: "",
      cliente: "",
    })
  }

  const handleContactar = (telefono: string, cliente: string) => {
    const mensaje = `Hola ${cliente}, le contacto desde la empresa de alquiler...`
    window.open(`https://wa.me/${telefono.replace(/\D/g, "")}?text=${encodeURIComponent(mensaje)}`, "_blank")
  }

  const handleVerDetalles = (id: string) => {
    router.push(`/pedidos/${id}`)
  }

  const handleCancelar = async (id: string) => {
    if (await confirmar("¿Está seguro de cancelar este pedido?")) {
      // Recargar pedidos después de cancelar
      const result = await getPedidos()
      if (result.success) {
        setPedidos(result.data)
      }
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando pedidos...</p>
        </div>
      </div>
    )
  }

  const totalPagado = pedidosFiltrados.reduce((sum, p) => sum + (p.pagado || 0), 0)
  const totalPendiente = pedidosFiltrados.reduce((sum, p) => {
    const totalPedido = calcularTotalPedido(p)
    const pagado = p.pagado || 0
    const pendiente = p.pendiente || (totalPedido - pagado)
    return sum + pendiente
  }, 0)

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por ID, cliente, empresa, ubicación o teléfono..."
                  className="pl-9"
                  value={filtros.busqueda}
                  onChange={(e) => setFiltros({ ...filtros, busqueda: e.target.value })}
                />
              </div>
              <Button
                variant={mostrarFiltros ? "default" : "outline"}
                onClick={() => setMostrarFiltros(!mostrarFiltros)}
              >
                <Filter className="w-4 h-4 mr-2" />
                Filtros
              </Button>
              {(filtros.estado !== "todos" ||
                filtros.fechaDesde ||
                filtros.fechaHasta ||
                filtros.cliente ||
                filtros.busqueda) && (
                <Button variant="ghost" onClick={limpiarFiltros}>
                  <X className="w-4 h-4 mr-2" />
                  Limpiar
                </Button>
              )}
            </div>

            {mostrarFiltros && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t">
                <div className="space-y-2">
                  <label htmlFor="filtro-estado">Estado</label>
                  <Select value={filtros.estado} onValueChange={(value) => setFiltros({ ...filtros, estado: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todos los estados" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos los estados</SelectItem>
                      <SelectItem value="pendiente">Pendiente</SelectItem>
                      <SelectItem value="pendiente_pago_anticipado">Pendiente de Pago</SelectItem>
                      <SelectItem value="confirmado">Confirmado</SelectItem>
                      <SelectItem value="reservado">Reservado</SelectItem>
                      <SelectItem value="en_servicio">En Servicio</SelectItem>
                      <SelectItem value="completado">Completado</SelectItem>
                      <SelectItem value="cancelado">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label htmlFor="filtro-fecha-desde">Fecha Desde</label>
                  <input
                    id="filtro-fecha-desde"
                    type="date"
                    value={filtros.fechaDesde}
                    onChange={(e) => setFiltros({ ...filtros, fechaDesde: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="filtro-fecha-hasta">Fecha Hasta</label>
                  <input
                    id="filtro-fecha-hasta"
                    type="date"
                    value={filtros.fechaHasta}
                    onChange={(e) => setFiltros({ ...filtros, fechaHasta: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="filtro-cliente">Cliente</label>
                  <input
                    id="filtro-cliente"
                    placeholder="Nombre del cliente"
                    value={filtros.cliente}
                    onChange={(e) => setFiltros({ ...filtros, cliente: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Mostrando {pedidosFiltrados.length} de {pedidos.length} pedidos
        </p>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Total pagado:</span>
          <span className="font-medium text-green-600">{formatCurrency(totalPagado)}</span>
          <span className="text-sm text-muted-foreground ml-4">Total pendiente:</span>
          <span className="font-medium text-red-600">{formatCurrency(totalPendiente)}</span>
        </div>
      </div>

      <div className="flex justify-end">
        <OrdenSelector valor={orden} onChange={setOrden} />
      </div>

      {pedidosFiltrados.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <p className="text-muted-foreground mb-4">No se encontraron pedidos con los filtros aplicados</p>
            <Button variant="outline" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {agruparPorCliente(pedidosFiltrados, (p) => p.cliente_nombre || p.cliente, {
            orden,
            getFecha: (p) => p.fecha_inicio || p.fecha_pedido || p.fechaRecogida,
            getImporte: (p) => calcularTotalPedido(p),
          }).map((grupo) => (
            <FamiliaSeccion
              key={grupo.clave}
              nombre={grupo.nombre}
              total={grupo.items.length}
              abierta={desplegados.has(grupo.clave)}
              onToggle={() => alternar(grupo.clave)}
            >
            <div className="space-y-4 border-l-2 ml-2 pl-4">
          {grupo.items.map((pedido) => {
            const nombreCliente = pedido.cliente_nombre || pedido.cliente || 'Cliente'
            const empresa = pedido.cliente_empresa || pedido.empresa
            const telefono = pedido.cliente_telefono || pedido.telefono || ''
            const numeroPedido = pedido.numero_pedido || pedido.numeroPedido || pedido.id
            const fechaInicio = pedido.fecha_inicio || pedido.fechaRecogida || pedido.fecha_pedido
            const fechaFin = pedido.fecha_fin || pedido.fechaDevolucion
            const ubicacion = pedido.ubicacion_entrega || pedido.ubicacion || pedido.calle || ''
            const total = calcularTotalPedido(pedido)
            const pagado = pedido.pagado || 0
            const pendiente = pedido.pendiente || (total - pagado)
            
            // Debug: ver qué fechas tiene el pedido
            logger.log('[Pedido]', numeroPedido, {
              fecha_inicio: pedido.fecha_inicio,
              fecha_fin: pedido.fecha_fin,
              fechaRecogida: pedido.fechaRecogida,
              fechaDevolucion: pedido.fechaDevolucion,
              fecha_pedido: pedido.fecha_pedido,
              fechaInicio,
              fechaFin
            })

            return (
            <Card key={pedido.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div>
                      <h3 className="font-semibold text-lg">{numeroPedido}</h3>
                      {pedido.nombre_evento && (
                        <p className="text-sm font-medium text-primary">{pedido.nombre_evento}</p>
                      )}
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <User className="w-4 h-4" />
                        <span>{nombreCliente}</span>
                        {empresa && <span>• {empresa}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge className={statusColors[pedido.estado as keyof typeof statusColors]}>
                      {statusLabels[pedido.estado as keyof typeof statusLabels]}
                    </Badge>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleVerDetalles(pedido.id)}>
                          <Eye className="mr-2 h-4 w-4" />
                          Ver detalles
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push(`/pedidos/${pedido.id}/editar`)}>
                          <Edit className="mr-2 h-4 w-4" />
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => window.open(`/api/pedidos/${pedido.id}/presupuesto`, '_blank')}>
                          <FileText className="mr-2 h-4 w-4" />
                          PDF Presupuesto
                        </DropdownMenuItem>
                        {telefono && (
                          <DropdownMenuItem onClick={() => handleContactar(telefono, nombreCliente)}>
                            <Phone className="mr-2 h-4 w-4" />
                            Contactar cliente
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem className="text-destructive" onClick={() => handleCancelar(pedido.id)}>
                          <Trash2 className="mr-2 h-4 w-4" />
                          Cancelar pedido
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">Fechas:</span>
                    </div>
                    {fechaInicio && fechaFin ? (
                      <>
                        <p className="text-sm text-muted-foreground ml-6">
                          Desde: {new Date(fechaInicio).toLocaleDateString('es-ES')}
                        </p>
                        <p className="text-sm text-muted-foreground ml-6">
                          Hasta: {new Date(fechaFin).toLocaleDateString('es-ES')}
                        </p>
                      </>
                    ) : fechaInicio ? (
                      <p className="text-sm text-muted-foreground ml-6">
                        {new Date(fechaInicio).toLocaleDateString('es-ES')}
                      </p>
                    ) : (
                      <p className="text-sm text-red-500 ml-6">
                        ⚠️ Fechas no disponibles
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <MapPin className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">Ubicación:</span>
                    </div>
                    <p className="text-sm text-muted-foreground ml-6">{ubicacion || 'No especificada'}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-medium">Artículos:</span>
                    </div>
                    <p className="text-sm text-muted-foreground ml-6">{pedido.articulos?.length || pedido.articulos || 0} artículos</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <Euro className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">Total:</span>
                    </div>
                    <p className="text-lg font-bold text-primary ml-6">{formatCurrency(total)}</p>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-4 border-t">
                  <div className="flex items-center gap-4 text-sm">
                    {telefono && <span className="text-muted-foreground">Contacto: {telefono}</span>}
                    <div className="flex items-center gap-2">
                      <span className="text-green-600">Pagado: {formatCurrency(pagado)}</span>
                      <span className="text-red-600">Pendiente: {formatCurrency(pendiente)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {telefono && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleContactar(telefono, nombreCliente)}
                      >
                        Contactar Cliente
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => router.push(`/pedidos/${pedido.id}/contrato`)}>
                      Contrato
                    </Button>
                    <Button size="sm" onClick={() => handleVerDetalles(pedido.id)}>
                      Ver Detalles
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            )
          })}
            </div>
            </FamiliaSeccion>
          ))}
        </div>
      )}
    </div>
  )
}

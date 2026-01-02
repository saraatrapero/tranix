"use client"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { 
  Search, 
  Download, 
  Truck, 
  FileText, 
  CheckCircle2, 
  Clock, 
  XCircle,
  Calendar,
  User,
  MapPin,
  Filter,
  X
} from "lucide-react"
import { getUsuariosPorRol } from "@/app/actions/admin-usuarios-actions"
import { getAlbaranesConJerarquia } from "@/app/actions/albaranes-actions"
import { getClientes } from "@/app/actions/clientes-actions"

interface Conductor {
  id: string
  username: string
  nombre: string
  apellidos: string
  email: string
}

interface AlbaranConDetalles {
  id: string
  numero_albaran: string
  tipo: string
  fecha_emision: string
  fecha_entrega: string | null
  estado: string
  direccion_entrega: string
  responsable_entrega: string | null
  firma_cliente: any
  cliente?: {
    id: string
    nombre: string
    apellidos?: string
    empresa?: string
  }
  pedido?: {
    numero_pedido: string
  }
}

interface Filtros {
  conductorId: string
  fechaDesde: string
  fechaHasta: string
  clienteId: string
  estado: string
  busqueda: string
}

export function InformeConductores() {
  const [conductores, setConductores] = useState<Conductor[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [albaranes, setAlbaranes] = useState<AlbaranConDetalles[]>([])
  const [cargando, setCargando] = useState(true)
  const [filtros, setFiltros] = useState<Filtros>({
    conductorId: "",
    fechaDesde: "",
    fechaHasta: "",
    clienteId: "",
    estado: "",
    busqueda: ""
  })

  // Cargar datos iniciales
  useEffect(() => {
    const cargarDatos = async () => {
      setCargando(true)
      try {
        const [conductoresRes, clientesRes, albaranesRes] = await Promise.all([
          getUsuariosPorRol("conductor"),
          getClientes(),
          getAlbaranesConJerarquia()
        ])

        if (conductoresRes.success && conductoresRes.data) {
          setConductores(conductoresRes.data)
        }
        if (clientesRes.success && clientesRes.data) {
          setClientes(clientesRes.data)
        }
        if (albaranesRes) {
          setAlbaranes(albaranesRes)
        }
      } catch (error) {
        console.error("Error cargando datos:", error)
      } finally {
        setCargando(false)
      }
    }
    cargarDatos()
  }, [])

  // Filtrar albaranes
  const albaranesFiltrados = useMemo(() => {
    return albaranes.filter(albaran => {
      // Filtro por conductor
      if (filtros.conductorId && albaran.responsable_entrega !== filtros.conductorId) {
        return false
      }

      // Filtro por fecha desde
      if (filtros.fechaDesde) {
        const fechaAlbaran = new Date(albaran.fecha_emision)
        const fechaDesde = new Date(filtros.fechaDesde)
        if (fechaAlbaran < fechaDesde) return false
      }

      // Filtro por fecha hasta
      if (filtros.fechaHasta) {
        const fechaAlbaran = new Date(albaran.fecha_emision)
        const fechaHasta = new Date(filtros.fechaHasta)
        fechaHasta.setHours(23, 59, 59)
        if (fechaAlbaran > fechaHasta) return false
      }

      // Filtro por cliente
      if (filtros.clienteId && albaran.cliente?.id !== filtros.clienteId) {
        return false
      }

      // Filtro por estado
      if (filtros.estado && albaran.estado !== filtros.estado) {
        return false
      }

      // Filtro por búsqueda (número albarán, cliente, dirección)
      if (filtros.busqueda) {
        const busqueda = filtros.busqueda.toLowerCase()
        const coincide = 
          albaran.numero_albaran?.toLowerCase().includes(busqueda) ||
          albaran.cliente?.nombre?.toLowerCase().includes(busqueda) ||
          albaran.cliente?.empresa?.toLowerCase().includes(busqueda) ||
          albaran.direccion_entrega?.toLowerCase().includes(busqueda) ||
          albaran.pedido?.numero_pedido?.toLowerCase().includes(busqueda)
        if (!coincide) return false
      }

      return true
    })
  }, [albaranes, filtros])

  // Estadísticas por conductor
  const estadisticasPorConductor = useMemo(() => {
    const stats: Record<string, { 
      total: number
      entregados: number
      pendientes: number
      firmados: number
    }> = {}

    conductores.forEach(c => {
      stats[c.id] = { total: 0, entregados: 0, pendientes: 0, firmados: 0 }
    })

    albaranesFiltrados.forEach(albaran => {
      if (albaran.responsable_entrega && stats[albaran.responsable_entrega]) {
        stats[albaran.responsable_entrega].total++
        if (albaran.estado === "entregado") stats[albaran.responsable_entrega].entregados++
        if (albaran.estado === "pendiente") stats[albaran.responsable_entrega].pendientes++
        if (albaran.firma_cliente) stats[albaran.responsable_entrega].firmados++
      }
    })

    return stats
  }, [conductores, albaranesFiltrados])

  // Limpiar filtros
  const limpiarFiltros = () => {
    setFiltros({
      conductorId: "",
      fechaDesde: "",
      fechaHasta: "",
      clienteId: "",
      estado: "",
      busqueda: ""
    })
  }

  // Obtener nombre del conductor
  const getNombreConductor = (id: string | null) => {
    if (!id) return "Sin asignar"
    const conductor = conductores.find(c => c.id === id)
    return conductor ? `${conductor.nombre} ${conductor.apellidos || ''}`.trim() : "Desconocido"
  }

  // Exportar a CSV
  const exportarCSV = () => {
    const headers = ["Albarán", "Tipo", "Fecha Emisión", "Fecha Entrega", "Conductor", "Cliente", "Dirección", "Estado", "Firmado", "Fecha/Hora Firma"]
    const rows = albaranesFiltrados.map(a => {
      let fechaHoraFirma = ""
      if (a.firma_cliente) {
        if (a.firma_cliente.fechaHora) {
          fechaHoraFirma = a.firma_cliente.fechaHora
        } else if (a.firma_cliente.timestamp) {
          fechaHoraFirma = new Date(a.firma_cliente.timestamp).toLocaleString('es-ES')
        }
      }
      return [
        a.numero_albaran,
        a.tipo,
        a.fecha_emision,
        a.fecha_entrega || "",
        getNombreConductor(a.responsable_entrega),
        a.cliente?.empresa || a.cliente?.nombre || "",
        a.direccion_entrega || "",
        a.estado,
        a.firma_cliente ? "Sí" : "No",
        fechaHoraFirma
      ]
    })

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `informe-conductores-${new Date().toISOString().split("T")[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case "entregado":
        return <Badge className="bg-green-100 text-green-700"><CheckCircle2 className="w-3 h-3 mr-1" />Entregado</Badge>
      case "pendiente":
        return <Badge className="bg-yellow-100 text-yellow-700"><Clock className="w-3 h-3 mr-1" />Pendiente</Badge>
      case "cancelado":
        return <Badge className="bg-red-100 text-red-700"><XCircle className="w-3 h-3 mr-1" />Cancelado</Badge>
      default:
        return <Badge variant="outline">{estado}</Badge>
    }
  }

  const getTipoBadge = (tipo: string) => {
    switch (tipo) {
      case "entrega":
        return <Badge className="bg-blue-100 text-blue-700">📦 Entrega</Badge>
      case "recogida":
        return <Badge className="bg-orange-100 text-orange-700">🔄 Recogida</Badge>
      case "limpieza":
        return <Badge className="bg-purple-100 text-purple-700">🧹 Limpieza</Badge>
      default:
        return <Badge variant="outline">{tipo}</Badge>
    }
  }

  const hayFiltrosActivos = filtros.conductorId || filtros.fechaDesde || filtros.fechaHasta || filtros.clienteId || filtros.estado || filtros.busqueda

  return (
    <div className="space-y-6">
      {/* Resumen por conductor */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {conductores.map(conductor => {
          const stats = estadisticasPorConductor[conductor.id] || { total: 0, entregados: 0, pendientes: 0, firmados: 0 }
          return (
            <Card 
              key={conductor.id} 
              className={`cursor-pointer transition-all hover:shadow-md ${filtros.conductorId === conductor.id ? 'ring-2 ring-primary' : ''}`}
              onClick={() => setFiltros(prev => ({ 
                ...prev, 
                conductorId: prev.conductorId === conductor.id ? "" : conductor.id 
              }))}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Truck className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{conductor.nombre} {conductor.apellidos}</CardTitle>
                    <CardDescription className="text-xs">{conductor.email}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Total:</span>
                    <span className="font-bold ml-2">{stats.total}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Firmados:</span>
                    <span className="font-bold ml-2 text-green-600">{stats.firmados}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Entregados:</span>
                    <span className="font-bold ml-2 text-blue-600">{stats.entregados}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Pendientes:</span>
                    <span className="font-bold ml-2 text-yellow-600">{stats.pendientes}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
        {conductores.length === 0 && !cargando && (
          <Card className="col-span-full">
            <CardContent className="py-8 text-center text-muted-foreground">
              <Truck className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No hay conductores registrados</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Filtros */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter className="w-5 h-5 text-muted-foreground" />
              <CardTitle className="text-lg">Filtros</CardTitle>
            </div>
            {hayFiltrosActivos && (
              <Button variant="ghost" size="sm" onClick={limpiarFiltros}>
                <X className="w-4 h-4 mr-1" />
                Limpiar filtros
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {/* Filtros rápidos de fecha */}
          <div className="flex flex-wrap gap-2 mb-4">
            <span className="text-sm text-muted-foreground self-center mr-2">Período:</span>
            <Button
              variant={filtros.fechaDesde === new Date().toISOString().split("T")[0] && filtros.fechaHasta === new Date().toISOString().split("T")[0] ? "default" : "outline"}
              size="sm"
              onClick={() => {
                const hoy = new Date().toISOString().split("T")[0]
                setFiltros(prev => ({ ...prev, fechaDesde: hoy, fechaHasta: hoy }))
              }}
            >
              <Calendar className="w-3 h-3 mr-1" />
              Hoy
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const hoy = new Date()
                const diaSemana = hoy.getDay()
                // Lunes = 1, queremos ir al lunes de esta semana
                const diffLunes = diaSemana === 0 ? -6 : 1 - diaSemana
                const lunes = new Date(hoy)
                lunes.setDate(hoy.getDate() + diffLunes)
                const domingo = new Date(lunes)
                domingo.setDate(lunes.getDate() + 6)
                setFiltros(prev => ({ 
                  ...prev, 
                  fechaDesde: lunes.toISOString().split("T")[0], 
                  fechaHasta: domingo.toISOString().split("T")[0] 
                }))
              }}
            >
              <Calendar className="w-3 h-3 mr-1" />
              Esta semana
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const hoy = new Date()
                const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
                const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
                setFiltros(prev => ({ 
                  ...prev, 
                  fechaDesde: primerDia.toISOString().split("T")[0], 
                  fechaHasta: ultimoDia.toISOString().split("T")[0] 
                }))
              }}
            >
              <Calendar className="w-3 h-3 mr-1" />
              Este mes
            </Button>
            <div className="border-l mx-2" />
            <span className="text-sm text-muted-foreground self-center mr-2">Estado:</span>
            <Button
              variant={filtros.estado === "pendiente" ? "default" : "outline"}
              size="sm"
              className={filtros.estado === "pendiente" ? "bg-yellow-500 hover:bg-yellow-600" : "border-yellow-400 text-yellow-700 hover:bg-yellow-50"}
              onClick={() => setFiltros(prev => ({ ...prev, estado: prev.estado === "pendiente" ? "" : "pendiente" }))}
            >
              <Clock className="w-3 h-3 mr-1" />
              Pendientes
            </Button>
            <Button
              variant={filtros.estado === "entregado" ? "default" : "outline"}
              size="sm"
              className={filtros.estado === "entregado" ? "bg-green-500 hover:bg-green-600" : "border-green-400 text-green-700 hover:bg-green-50"}
              onClick={() => setFiltros(prev => ({ ...prev, estado: prev.estado === "entregado" ? "" : "entregado" }))}
            >
              <CheckCircle2 className="w-3 h-3 mr-1" />
              Realizados
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* Búsqueda */}
            <div className="lg:col-span-2">
              <Label className="text-xs text-muted-foreground">Buscar</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Albarán, cliente, dirección..."
                  value={filtros.busqueda}
                  onChange={(e) => setFiltros(prev => ({ ...prev, busqueda: e.target.value }))}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Conductor */}
            <div>
              <Label className="text-xs text-muted-foreground">Conductor</Label>
              <Select 
                value={filtros.conductorId} 
                onValueChange={(v) => setFiltros(prev => ({ ...prev, conductorId: v === "all" ? "" : v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {conductores.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nombre} {c.apellidos}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Fecha desde */}
            <div>
              <Label className="text-xs text-muted-foreground">Fecha desde</Label>
              <Input
                type="date"
                value={filtros.fechaDesde}
                onChange={(e) => setFiltros(prev => ({ ...prev, fechaDesde: e.target.value }))}
              />
            </div>

            {/* Fecha hasta */}
            <div>
              <Label className="text-xs text-muted-foreground">Fecha hasta</Label>
              <Input
                type="date"
                value={filtros.fechaHasta}
                onChange={(e) => setFiltros(prev => ({ ...prev, fechaHasta: e.target.value }))}
              />
            </div>

            {/* Estado */}
            <div>
              <Label className="text-xs text-muted-foreground">Estado</Label>
              <Select 
                value={filtros.estado} 
                onValueChange={(v) => setFiltros(prev => ({ ...prev, estado: v === "all" ? "" : v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="pendiente">Pendiente</SelectItem>
                  <SelectItem value="entregado">Entregado</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Filtro de cliente (segunda fila) */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="lg:col-span-2">
              <Label className="text-xs text-muted-foreground">Cliente</Label>
              <Select 
                value={filtros.clienteId} 
                onValueChange={(v) => setFiltros(prev => ({ ...prev, clienteId: v === "all" ? "" : v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todos los clientes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los clientes</SelectItem>
                  {clientes.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.empresa || `${c.nombre} ${c.apellidos || ''}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="lg:col-span-4 flex items-end justify-end">
              <Button onClick={exportarCSV} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Exportar CSV
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Resultados */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Servicios de Conductores</CardTitle>
              <CardDescription>
                {albaranesFiltrados.length} {albaranesFiltrados.length === 1 ? 'albarán encontrado' : 'albaranes encontrados'}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {cargando ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="animate-pulse flex gap-4 p-4 border rounded-lg">
                  <div className="w-16 h-16 bg-muted rounded"></div>
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-muted rounded w-1/4"></div>
                    <div className="h-3 bg-muted rounded w-1/2"></div>
                    <div className="h-3 bg-muted rounded w-1/3"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : albaranesFiltrados.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No se encontraron albaranes con los filtros seleccionados</p>
            </div>
          ) : (
            <div className="space-y-3">
              {albaranesFiltrados.map(albaran => {
                // Colores según estado
                const esEntregado = albaran.estado === "entregado"
                const esPendiente = albaran.estado === "pendiente"
                const esCancelado = albaran.estado === "cancelado"
                
                let borderColor = "border-gray-200"
                let bgColor = "hover:bg-muted/50"
                
                if (esEntregado) {
                  borderColor = "border-l-4 border-l-green-500 border-t border-r border-b border-green-200"
                  bgColor = "bg-green-50/50 hover:bg-green-100/50"
                } else if (esPendiente) {
                  borderColor = "border-l-4 border-l-yellow-500 border-t border-r border-b border-yellow-200"
                  bgColor = "bg-yellow-50/50 hover:bg-yellow-100/50"
                } else if (esCancelado) {
                  borderColor = "border-l-4 border-l-red-500 border-t border-r border-b border-red-200"
                  bgColor = "bg-red-50/50 hover:bg-red-100/50"
                }
                
                return (
                <div 
                  key={albaran.id} 
                  className={`flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-lg transition-colors ${borderColor} ${bgColor}`}
                >
                  {/* Info principal */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{albaran.numero_albaran}</span>
                      {getTipoBadge(albaran.tipo)}
                      {getEstadoBadge(albaran.estado)}
                      {albaran.firma_cliente && (
                        <Badge className="bg-green-100 text-green-700" title={
                          albaran.firma_cliente?.fechaHora 
                            ? `Firmado: ${albaran.firma_cliente.fechaHora}` 
                            : albaran.firma_cliente?.timestamp 
                              ? `Firmado: ${new Date(albaran.firma_cliente.timestamp).toLocaleString('es-ES')}`
                              : undefined
                        }>
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Firmado
                          {(albaran.firma_cliente?.fechaHora || albaran.firma_cliente?.timestamp) && (
                            <span className="ml-1 text-xs opacity-75">
                              ({albaran.firma_cliente.fechaHora || new Date(albaran.firma_cliente.timestamp).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})
                            </span>
                          )}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2 text-sm text-muted-foreground space-y-1">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" />
                        <span>{albaran.cliente?.empresa || albaran.cliente?.nombre || "Sin cliente"}</span>
                      </div>
                      {albaran.direccion_entrega && (
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4" />
                          <span className="truncate">{albaran.direccion_entrega}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Conductor */}
                  <div className="flex items-center gap-2 text-sm">
                    <Truck className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">{getNombreConductor(albaran.responsable_entrega)}</span>
                  </div>

                  {/* Fechas */}
                  <div className="text-right text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Calendar className="w-4 h-4" />
                      <span>Emitido: {new Date(albaran.fecha_emision).toLocaleDateString('es-ES')}</span>
                    </div>
                    {albaran.fecha_entrega && (
                      <div className="text-muted-foreground">
                        Entrega: {new Date(albaran.fecha_entrega).toLocaleDateString('es-ES')}
                      </div>
                    )}
                  </div>
                </div>
              )})}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

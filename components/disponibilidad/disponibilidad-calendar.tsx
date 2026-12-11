"use client"

import { agruparPorFamilia, claveFamilia } from "@/lib/familias"
import { Fragment, useState, useEffect, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Input } from "@/components/ui/input"
import { ChevronUp, ChevronDown, MoreHorizontal, Eye, Calendar, Clock, Package, AlertCircle } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getDisponibilidadArticulos, crearReservaRapida } from "@/app/actions/disponibilidad-actions"
import { getClientes } from "@/app/actions/clientes-actions"
import { useToast } from "@/hooks/use-toast"
import { Loader2 } from "lucide-react"

interface DisponibilidadCalendarProps {
  searchTerm?: string
  filtros?: any
  zoomLevel?: string
  fechaDesde?: string
  fechaHasta?: string
}

// Configuración de zoom para diferentes niveles
const ZOOM_CONFIG: Record<string, { slots: number; label: string; format: (i: number, fecha: string) => string; slotWidth: number }> = {
  "6h": { 
    slots: 6, 
    label: "6 horas", 
    format: (i, fecha) => {
      const now = new Date()
      const startHour = Math.max(0, now.getHours() - 3)
      return `${String(startHour + i).padStart(2, "0")}:00`
    },
    slotWidth: 120
  },
  "12h": { 
    slots: 12, 
    label: "12 horas", 
    format: (i, fecha) => `${String(i * 2).padStart(2, "0")}:00`,
    slotWidth: 80
  },
  "24h": { 
    slots: 24, 
    label: "24 horas", 
    format: (i, fecha) => `${String(i).padStart(2, "0")}:00`,
    slotWidth: 60
  },
  "48h": { 
    slots: 48, 
    label: "48 horas", 
    format: (i, fecha) => {
      const day = Math.floor(i / 24)
      const hour = i % 24
      return day === 0 ? `${String(hour).padStart(2, "0")}:00` : `D${day+1} ${String(hour).padStart(2, "0")}:00`
    },
    slotWidth: 40
  },
  "7d": { 
    slots: 7, 
    label: "7 días", 
    format: (i, fecha) => {
      const d = new Date(fecha)
      d.setDate(d.getDate() + i)
      return d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })
    },
    slotWidth: 100
  },
  "14d": { 
    slots: 14, 
    label: "14 días", 
    format: (i, fecha) => {
      const d = new Date(fecha)
      d.setDate(d.getDate() + i)
      return d.toLocaleDateString("es-ES", { day: "numeric", month: "short" })
    },
    slotWidth: 70
  },
  "30d": { 
    slots: 30, 
    label: "30 días", 
    format: (i, fecha) => {
      const d = new Date(fecha)
      d.setDate(d.getDate() + i)
      return String(d.getDate())
    },
    slotWidth: 40
  },
  "6mth": { 
    slots: 26, 
    label: "6 meses (semanas)", 
    format: (i, fecha) => {
      const d = new Date(fecha)
      d.setDate(d.getDate() + (i * 7))
      return `S${i + 1}`
    },
    slotWidth: 50
  },
  "1y": { 
    slots: 12, 
    label: "1 año (meses)", 
    format: (i, fecha) => {
      const d = new Date(fecha)
      d.setMonth(d.getMonth() + i)
      return d.toLocaleDateString("es-ES", { month: "short" })
    },
    slotWidth: 80
  }
}


// ---- Intervalos reales de cada columna del calendario ----
function intervaloSlot(zoom: string, desde: string, i: number): [Date, Date] {
  const [y, m, d] = (desde || "").split("-").map(Number)
  const base = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1)
  const hora = (n: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate(), n)
  const dias = (n: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + n)
  switch (zoom) {
    case "6h": {
      const s = Math.max(0, new Date().getHours() - 3)
      return [hora(s + i), hora(s + i + 1)]
    }
    case "12h":
      return [hora(i * 2), hora(i * 2 + 2)]
    case "7d":
    case "14d":
    case "30d":
      return [dias(i), dias(i + 1)]
    case "6mth":
      return [dias(i * 7), dias(i * 7 + 7)]
    case "1y":
      return [new Date(base.getFullYear(), base.getMonth() + i, 1), new Date(base.getFullYear(), base.getMonth() + i + 1, 1)]
    default:
      return [hora(i), hora(i + 1)] // 24h y 48h
  }
}

const aFechaLocal = (f: string, sumarDias = 0) => {
  const [y, m, d] = String(f || "").slice(0, 10).split("-").map(Number)
  return new Date(y, (m || 1) - 1, (d || 1) + sumarDias)
}
const aISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** Una reserva ocupa desde el inicio del día de inicio hasta el final del día de fin */
const solapaConSlot = (r: any, ini: Date, fin: Date) => {
  if (!r?.fechaInicio) return false
  const rIni = aFechaLocal(r.fechaInicio)
  const rFin = aFechaLocal(r.fechaFin || r.fechaInicio, 1)
  return rIni < fin && rFin > ini
}

export function DisponibilidadCalendar({
  searchTerm = "",
  filtros = {},
  zoomLevel = "24h",
  fechaDesde,
  fechaHasta,
}: DisponibilidadCalendarProps) {
  const [expandedArticulos, setExpandedArticulos] = useState<string[]>([])
  const [articulos, setArticulos] = useState<any[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isContratoOpen, setIsContratoOpen] = useState(false)
  const [isDetalleOpen, setIsDetalleOpen] = useState(false)
  const [articuloSeleccionado, setArticuloSeleccionado] = useState<any>(null)
  const [formData, setFormData] = useState({
    clienteId: "",
    fechaInicio: fechaDesde || "",
    fechaFin: fechaHasta || "",
    horaInicio: "09:00",
    horaFin: "18:00",
    notas: "",
  })
  const [creandoReserva, setCreandoReserva] = useState(false)
  const { toast } = useToast()

  // Cargar datos iniciales
  // Rango real que muestra el calendario según el zoom (para consultar todo lo que se ve)
  const rangoConsulta = (() => {
    const desde = fechaDesde || aISO(new Date())
    const cfg = ZOOM_CONFIG[zoomLevel] || ZOOM_CONFIG["24h"]
    const [, finUltimo] = intervaloSlot(zoomLevel, desde, cfg.slots - 1)
    const hasta = aISO(new Date(finUltimo.getFullYear(), finUltimo.getMonth(), finUltimo.getDate() - (finUltimo.getHours() === 0 ? 1 : 0)))
    return { desde: zoomLevel === "1y" ? aISO(intervaloSlot(zoomLevel, desde, 0)[0]) : desde, hasta: hasta > (fechaHasta || "") ? hasta : fechaHasta || hasta }
  })()

  useEffect(() => {
    cargarDatos()
  }, [fechaDesde, fechaHasta, zoomLevel, filtros.categoria, searchTerm])

  const cargarDatos = async () => {
    setLoading(true)
    try {
      // Cargar disponibilidad
      const resultDisp = await getDisponibilidadArticulos({
        fechaInicio: rangoConsulta.desde,
        fechaFin: rangoConsulta.hasta,
        categoriaId: filtros.categoria,
        search: searchTerm,
      })

      if (resultDisp.success && resultDisp.data) {
        let filtered = resultDisp.data

        // Filtrar por estado de disponibilidad
        if (filtros.estado === "disponible") {
          filtered = filtered.filter((art: any) => art.disponibles > 0)
        } else if (filtros.estado === "ocupado") {
          filtered = filtered.filter((art: any) => art.disponibles < art.cantidad)
        }

        // Ordenar agrupando por familia (las dos columnas usan este mismo orden)
        setArticulos(agruparPorFamilia(filtered, (a: any) => a.categoria, (a: any) => a.nombre).flatMap((g) => g.articulos))
      } else {
        console.error("[DisponibilidadCalendar] Error:", resultDisp.error)
        toast({
          title: "Error",
          description: "No se pudo cargar la disponibilidad",
          variant: "destructive",
        })
      }

      // Cargar clientes para el selector
      const resultClientes = await getClientes({})
      if (resultClientes.success && resultClientes.data) {
        setClientes(resultClientes.data)
      }
    } catch (error) {
      console.error("[DisponibilidadCalendar] Error cargando datos:", error)
    } finally {
      setLoading(false)
    }
  }

  const toggleArticulo = (articuloId: string) => {
    setExpandedArticulos((prev) =>
      prev.includes(articuloId) ? prev.filter((id) => id !== articuloId) : [...prev, articuloId],
    )
  }

  const handleContratar = (articulo: any, entidad?: any) => {
    setArticuloSeleccionado({ ...articulo, entidadSeleccionada: entidad })
    setFormData({
      clienteId: "",
      fechaInicio: fechaDesde || new Date().toISOString().split("T")[0],
      fechaFin: fechaHasta || new Date().toISOString().split("T")[0],
      horaInicio: "09:00",
      horaFin: "18:00",
      notas: "",
    })
    setIsContratoOpen(true)
  }

  const handleVerDetalle = (articulo: any, entidad?: any) => {
    setArticuloSeleccionado({ ...articulo, entidadSeleccionada: entidad })
    setIsDetalleOpen(true)
  }

  const procesarContrato = async () => {
    if (!formData.clienteId) {
      toast({
        title: "Error",
        description: "Debes seleccionar un cliente",
        variant: "destructive",
      })
      return
    }

    setCreandoReserva(true)
    try {
      const result = await crearReservaRapida({
        articuloId: articuloSeleccionado.id,
        entidadId: articuloSeleccionado.entidadSeleccionada?.id,
        clienteId: formData.clienteId,
        fechaInicio: formData.fechaInicio,
        fechaFin: formData.fechaFin,
        horaInicio: formData.horaInicio,
        horaFin: formData.horaFin,
        notas: formData.notas,
      })

      if (result.success) {
        toast({
          title: "Reserva creada",
          description: "La reserva se ha creado correctamente",
        })
        setIsContratoOpen(false)
        setArticuloSeleccionado(null)
        cargarDatos() // Recargar disponibilidad
      } else {
        toast({
          title: "Error",
          description: result.error || "No se pudo crear la reserva",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("[procesarContrato] Error:", error)
      toast({
        title: "Error",
        description: "Error al crear la reserva",
        variant: "destructive",
      })
    } finally {
      setCreandoReserva(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[600px]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (articulos.length === 0) {
    return (
      <Card className="h-[600px]">
        <CardContent className="flex flex-col items-center justify-center h-full text-center">
          <Package className="w-12 h-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">No hay artículos disponibles</h3>
          <p className="text-sm text-muted-foreground">
            {searchTerm || filtros.categoria || filtros.estado
              ? "Intenta cambiar los filtros de búsqueda"
              : "Todavía no hay artículos configurados en el sistema"}
          </p>
        </CardContent>
      </Card>
    )
  }

  // Familias (los artículos ya vienen ordenados por familia): nombre y nº de artículos
  const infoFamilias = new Map(
    agruparPorFamilia(articulos, (a: any) => a.categoria, (a: any) => a.nombre).map((g) => [g.clave, g]),
  )
  const cabeceraFamilia = (articulo: any, idx: number) => {
    const clave = claveFamilia(articulo.categoria)
    if (idx > 0 && claveFamilia(articulos[idx - 1].categoria) === clave) return null
    const g = infoFamilias.get(clave)
    return g ? { nombre: g.nombre, total: g.articulos.length } : null
  }

  return (
    <div className="flex gap-6 h-[600px]">
      {/* Panel izquierdo - Lista de artículos */}
      <div className="w-80 space-y-2">
        <div className="text-sm font-medium text-muted-foreground mb-4">
          {fechaDesde === fechaHasta ? fechaDesde : `${fechaDesde} - ${fechaHasta}`}
        </div>
        <ScrollArea className="h-[560px]">
          <div className="space-y-2 pr-4">
            {articulos.map((articulo, idxArt) => {
              const isExpanded = expandedArticulos.includes(articulo.id)
              const entidades = articulo.entidades || []
              const cab = cabeceraFamilia(articulo, idxArt)
              return (
                <Fragment key={articulo.id}>
                {cab && (
                  <div className="flex items-center justify-between px-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <span>{cab.nombre}</span>
                    <Badge variant="secondary" className="text-xs">{cab.total}</Badge>
                  </div>
                )}
                <Card className="">
                  <CardContent className="p-0">
                    <div
                      className="flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/50"
                      onClick={() => toggleArticulo(articulo.id)}
                    >
                      <div className="w-10 h-10 bg-muted rounded-lg flex items-center justify-center overflow-hidden">
                        {articulo.imagen ? (
                          <img
                            src={articulo.imagen}
                            alt={articulo.nombre}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{articulo.nombre}</p>
                        <p className="text-xs text-muted-foreground">{articulo.codigo}</p>
                        <p className="text-xs text-green-600">€{articulo.precio.toFixed(2)}/día</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={articulo.disponibles > 0 ? "default" : "destructive"} className="text-xs">
                          {articulo.disponibles}/{articulo.cantidad}
                        </Badge>
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>

                    {isExpanded && entidades.length > 0 && (
                      <div className="border-t bg-muted/25">
                        {entidades.map((entidad: any, index: number) => {
                          return (
                            <div key={entidad.id} className="flex items-center gap-3 p-3 border-b last:border-b-0">
                              <div className="w-6 h-6 bg-muted rounded-full flex items-center justify-center">
                                <span className="text-xs font-medium">{index + 1}</span>
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-mono">{entidad.codigo}</p>
                                {entidad.reservas && entidad.reservas.length > 0 && (
                                  <p className="text-xs text-muted-foreground truncate">
                                    {entidad.reservas[0].cliente}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <Badge variant={entidad.disponible ? "outline" : "destructive"} className="text-xs">
                                  {entidad.disponible ? "Libre" : "Ocupado"}
                                </Badge>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 w-6 p-0"
                                  onClick={() => handleVerDetalle(articulo, entidad)}
                                >
                                  <Eye className="w-3 h-3" />
                                </Button>
                                {entidad.disponible && (
                                  <Button
                                    size="sm"
                                    variant="default"
                                    className="h-6 px-2 text-xs"
                                    onClick={() => handleContratar(articulo, entidad)}
                                  >
                                    Reservar
                                  </Button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
                </Fragment>
              )
            })}
          </div>
        </ScrollArea>
      </div>

      {/* Panel derecho - Timeline */}
      <div className="flex-1">
        <Card className="h-full">
          <CardContent className="p-0 h-full flex flex-col">
            {/* Header del timeline */}
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-4">
                <h3 className="font-medium">
                  {ZOOM_CONFIG[zoomLevel]?.label || "Vista del día"}
                </h3>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="w-4 h-4" />
                  <span>{new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {articulos.reduce((sum, art) => sum + art.disponibles, 0)} disponibles
                </Badge>
                <Badge variant="destructive" className="text-xs">
                  {articulos.reduce((sum, art) => sum + (art.cantidad - art.disponibles), 0)} ocupados
                </Badge>
              </div>
            </div>

            {/* Timeline grid */}
            <div className="relative flex-1 overflow-hidden">
              {/* Header de slots de tiempo */}
              <div className="flex border-b bg-gray-50 dark:bg-gray-900 sticky top-0 z-[100]">
                <div className="w-32 p-2 border-r bg-white dark:bg-gray-950 flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-medium text-muted-foreground">Artículo</span>
                </div>
                <ScrollArea className="flex-1">
                  <div className="flex">
                    {Array.from({ length: ZOOM_CONFIG[zoomLevel]?.slots || 24 }, (_, i) => {
                      const config = ZOOM_CONFIG[zoomLevel] || ZOOM_CONFIG["24h"]
                      const label = config.format(i, fechaDesde || new Date().toISOString().split('T')[0])
                      return (
                        <div 
                          key={i} 
                          className="p-2 text-center text-xs font-medium border-r flex-shrink-0"
                          style={{ width: config.slotWidth }}
                        >
                          {label}
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
              </div>

              {/* Contenido del timeline */}
              <ScrollArea className="h-[calc(100%-60px)]">
                <div className="space-y-0">
                  {articulos.map((articulo, idxArt) => {
                    const isExpanded = expandedArticulos.includes(articulo.id)
                    const entidades = articulo.entidades || []
                    const itemsToShow = isExpanded && entidades.length > 0 ? entidades : [articulo]
                    const cab = cabeceraFamilia(articulo, idxArt)

                    return (
                    <Fragment key={articulo.id}>
                    {cab && (
                      <div className="border-b bg-muted/60 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {cab.nombre} ({cab.total})
                      </div>
                    )}
                    {itemsToShow.map((item: any, index: number) => {
                      const isEntidad = item.id !== articulo.id
                      const estaDisponible = isEntidad ? item.disponible : articulo.disponibles > 0
                      const config = ZOOM_CONFIG[zoomLevel] || ZOOM_CONFIG["24h"]
                      
                      return (
                        <div key={isEntidad ? item.id : articulo.id} className="flex border-b hover:bg-muted/25">
                          <div className="w-32 p-2 border-r bg-muted/25 flex items-center justify-center flex-shrink-0">
                            <span className="text-xs font-medium truncate max-w-full text-center">
                              {isEntidad ? item.codigo : articulo.nombre}
                            </span>
                          </div>
                          <div className="flex-1 relative">
                            <ScrollArea className="h-12">
                              <div className="flex h-12">
                                {Array.from({ length: config.slots }, (_, slotIndex) => {
                                  const [slotIni, slotFin] = intervaloSlot(zoomLevel, rangoConsulta.desde, slotIndex)
                                  const todasEntidades: any[] = articulo.entidades || []
                                  let ocupado = false
                                  let tip = ""
                                  let etiqueta = ""
                                  let libres = 0
                                  if (isEntidad) {
                                    const r = (item.reservas || []).find((x: any) => solapaConSlot(x, slotIni, slotFin))
                                    const enMantenimiento = item.estado && item.estado !== "disponible"
                                    ocupado = !!r || !!enMantenimiento
                                    if (r) {
                                      tip = `${r.cliente} · ${r.numero || (r.origen === "pedido" ? "Pedido" : "Reserva")} (${r.estado})`
                                      const [prevIni, prevFin] = intervaloSlot(zoomLevel, rangoConsulta.desde, slotIndex - 1)
                                      if (slotIndex === 0 || !solapaConSlot(r, prevIni, prevFin)) etiqueta = r.cliente
                                    } else if (enMantenimiento) tip = `Estado: ${item.estado}`
                                  } else {
                                    libres = todasEntidades.filter(
                                      (e) => e.estado === "disponible" && !(e.reservas || []).some((x: any) => solapaConSlot(x, slotIni, slotFin)),
                                    ).length
                                    ocupado = libres === 0
                                    tip = ocupado ? "Sin unidades libres" : `${libres} de ${todasEntidades.length} libres`
                                  }
                                  const parcial = !isEntidad && !ocupado && libres < todasEntidades.length

                                  return (
                                    <div
                                      key={slotIndex}
                                      className={`border-r h-full relative transition-colors flex-shrink-0 overflow-hidden ${
                                        ocupado
                                          ? "bg-red-100 dark:bg-red-950/40"
                                          : parcial
                                            ? "bg-amber-50 hover:bg-amber-100 cursor-pointer dark:bg-amber-950/30"
                                            : "bg-green-50 hover:bg-green-100 cursor-pointer dark:bg-green-950/30 dark:hover:bg-green-900/40"
                                      }`}
                                      style={{ width: config.slotWidth }}
                                      title={tip || "Disponible - Click para reservar"}
                                      onClick={() => {
                                        if (!ocupado) handleContratar(articulo, isEntidad ? item : undefined)
                                      }}
                                    >
                                      {etiqueta && (
                                        <span className="absolute left-1 top-1 text-[10px] leading-tight font-medium text-red-800 whitespace-nowrap z-10">
                                          {etiqueta}
                                        </span>
                                      )}
                                      {!isEntidad && !ocupado && todasEntidades.length > 0 && (
                                        <span className="absolute inset-0 flex items-center justify-center text-[10px] text-gray-500">{libres}</span>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            </ScrollArea>
                          </div>
                        </div>
                      )
                    })}
                    </Fragment>
                    )
                  })}
                </div>
              </ScrollArea>

              {/* Línea de tiempo actual (solo para vistas de horas) */}
              {["6h", "12h", "24h", "48h"].includes(zoomLevel) && (
                <div 
                  className="absolute top-[60px] w-0.5 h-full bg-blue-500 z-[200] pointer-events-none"
                  style={{ 
                    left: `calc(8rem + ${(() => {
                      const config = ZOOM_CONFIG[zoomLevel] || ZOOM_CONFIG["24h"]
                      const now = new Date()
                      let currentSlot = 0
                      
                      if (zoomLevel === "6h") {
                        const startHour = Math.max(0, now.getHours() - 3)
                        currentSlot = now.getHours() - startHour
                      } else if (zoomLevel === "12h") {
                        currentSlot = now.getHours() / 2
                      } else if (zoomLevel === "24h") {
                        currentSlot = now.getHours()
                      } else if (zoomLevel === "48h") {
                        currentSlot = now.getHours() // Primer día
                      }
                      
                      return (currentSlot / config.slots) * (config.slots * config.slotWidth)
                    })()}px)` 
                  }}
                >
                  <div className="absolute -top-1 -left-1 w-3 h-3 bg-blue-500 rounded-full animate-pulse"></div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Modal de Contratación */}
      <Dialog open={isContratoOpen} onOpenChange={setIsContratoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Contratar Artículo</DialogTitle>
            <DialogDescription>Crear nueva reserva para {articuloSeleccionado?.nombre}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cliente">Cliente</Label>
              <Input id="cliente" placeholder="Nombre del cliente" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="fecha-inicio">Fecha Inicio</Label>
                <Input id="fecha-inicio" type="date" defaultValue={fechaDesde} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fecha-fin">Fecha Fin</Label>
                <Input id="fecha-fin" type="date" defaultValue={fechaHasta} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="hora-inicio">Hora Inicio</Label>
                <Input id="hora-inicio" type="time" defaultValue="09:00" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hora-fin">Hora Fin</Label>
                <Input id="hora-fin" type="time" defaultValue="18:00" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notas">Notas</Label>
              <Textarea id="notas" placeholder="Notas adicionales..." />
            </div>

            <div className="flex gap-2">
              <Button onClick={procesarContrato} className="flex-1">
                <Calendar className="w-4 h-4 mr-2" />
                Crear Reserva
              </Button>
              <Button variant="outline" onClick={() => setIsContratoOpen(false)} className="flex-1">
                Cancelar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Detalle */}
      <Dialog open={isDetalleOpen} onOpenChange={setIsDetalleOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalle del Artículo</DialogTitle>
            <DialogDescription>Información completa de {articuloSeleccionado?.nombre}</DialogDescription>
          </DialogHeader>
          {articuloSeleccionado && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <img
                  src={articuloSeleccionado.imagen || "/placeholder.svg"}
                  alt={articuloSeleccionado.nombre}
                  className="w-16 h-16 object-cover rounded-lg"
                />
                <div>
                  <h3 className="font-medium">{articuloSeleccionado.nombre}</h3>
                  <p className="text-sm text-muted-foreground">Código: {articuloSeleccionado.codigo}</p>
                  <p className="text-sm text-green-600">€{articuloSeleccionado.precio}/día</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium">Cantidad Total:</span>
                  <p>{articuloSeleccionado.cantidad}</p>
                </div>
                <div>
                  <span className="font-medium">Disponibles:</span>
                  <p>{articuloSeleccionado.disponibles}</p>
                </div>
                <div>
                  <span className="font-medium">Categoría:</span>
                  <p className="capitalize">{articuloSeleccionado.categoria}</p>
                </div>
                <div>
                  <span className="font-medium">Estado:</span>
                  <Badge variant={articuloSeleccionado.disponibles > 0 ? "default" : "destructive"}>
                    {articuloSeleccionado.disponibles > 0 ? "Disponible" : "Ocupado"}
                  </Badge>
                </div>
              </div>

              {articuloSeleccionado.reservas?.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2">Reservas Activas:</h4>
                  <div className="space-y-2">
                    {articuloSeleccionado.reservas.map((reserva: any, index: number) => (
                      <div key={index} className="p-2 bg-muted rounded-lg text-sm">
                        <p className="font-medium">{reserva.cliente}</p>
                        <p className="text-muted-foreground">
                          <Clock className="w-3 h-3 inline mr-1" />
                          {reserva.desde} - {reserva.hasta}
                        </p>
                        <Badge variant="secondary" className="text-xs">
                          {reserva.estado}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button onClick={() => setIsDetalleOpen(false)} className="w-full">
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

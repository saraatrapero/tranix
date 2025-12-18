"use client"

import { useState, useEffect } from "react"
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
  useEffect(() => {
    cargarDatos()
  }, [fechaDesde, fechaHasta, filtros.categoria, searchTerm])

  const cargarDatos = async () => {
    setLoading(true)
    try {
      // Cargar disponibilidad
      const resultDisp = await getDisponibilidadArticulos({
        fechaInicio: fechaDesde || new Date().toISOString().split("T")[0],
        fechaFin: fechaHasta || new Date().toISOString().split("T")[0],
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

        setArticulos(filtered)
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

  return (
    <div className="flex gap-6 h-[600px]">
      {/* Panel izquierdo - Lista de artículos */}
      <div className="w-80 space-y-2">
        <div className="text-sm font-medium text-muted-foreground mb-4">
          {fechaDesde === fechaHasta ? fechaDesde : `${fechaDesde} - ${fechaHasta}`}
        </div>
        <ScrollArea className="h-[560px]">
          <div className="space-y-2 pr-4">
            {articulos.map((articulo) => {
              const isExpanded = expandedArticulos.includes(articulo.id)
              const entidades = articulo.entidades || []
              return (
                <Card key={articulo.id} className="overflow-hidden">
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
                <h3 className="font-medium">Vista del día</h3>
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
              {/* Header de horas */}
              <div className="flex border-b bg-muted/25 sticky top-0 z-[100]">
                <div className="w-32 p-2 border-r bg-background flex items-center justify-center">
                  <span className="text-xs font-medium text-muted-foreground">Artículo</span>
                </div>
                <ScrollArea className="flex-1" orientation="horizontal">
                  <div className="flex">
                    {Array.from({ length: 24 }, (_, i) => {
                      const hora = String(i).padStart(2, "0") + ":00"
                      return (
                        <div key={hora} className="w-20 p-2 text-center text-xs font-medium border-r">
                          {hora}
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
              </div>

              {/* Contenido del timeline */}
              <ScrollArea className="h-[calc(100%-60px)]">
                <div className="space-y-0">
                  {articulos.map((articulo) => {
                    const isExpanded = expandedArticulos.includes(articulo.id)
                    const entidades = articulo.entidades || []
                    const itemsToShow = isExpanded && entidades.length > 0 ? entidades : [articulo]

                    return itemsToShow.map((item: any, index: number) => {
                      const isEntidad = item.id !== articulo.id
                      const estaDisponible = isEntidad ? item.disponible : articulo.disponibles > 0
                      
                      return (
                        <div key={isEntidad ? item.id : articulo.id} className="flex border-b hover:bg-muted/25">
                          <div className="w-32 p-2 border-r bg-muted/25 flex items-center justify-center">
                            <span className="text-xs font-medium truncate max-w-full text-center">
                              {isEntidad ? item.codigo : articulo.nombre}
                            </span>
                          </div>
                          <div className="flex-1 relative">
                            <ScrollArea orientation="horizontal" className="h-12">
                              <div className="flex h-12">
                                {Array.from({ length: 24 }, (_, hourIndex) => {
                                  // Determinar si esta hora está ocupada por alguna reserva
                                  let horaOcupada = false
                                  if (isEntidad && item.reservas && item.reservas.length > 0) {
                                    // Simplificado: si hay reservas, marcar como ocupado
                                    horaOcupada = true
                                  }

                                  return (
                                    <div
                                      key={hourIndex}
                                      className={`w-20 border-r h-full relative transition-colors ${
                                        estaDisponible && !horaOcupada
                                          ? "bg-green-50 hover:bg-green-100 cursor-pointer"
                                          : "bg-red-50"
                                      }`}
                                      title={
                                        estaDisponible && !horaOcupada
                                          ? "Disponible - Click para reservar"
                                          : "Ocupado"
                                      }
                                      onClick={() => {
                                        if (estaDisponible && !horaOcupada) {
                                          handleContratar(articulo, isEntidad ? item : undefined)
                                        }
                                      }}
                                    >
                                      {/* Barra de estado */}
                                      {!estaDisponible || horaOcupada ? (
                                        <div className="absolute inset-0 bg-red-400/20" />
                                      ) : null}
                                    </div>
                                  )
                                })}
                              </div>
                            </ScrollArea>
                          </div>
                        </div>
                      )
                    })
                  })}
                </div>
              </ScrollArea>

              {/* Línea de tiempo actual */}
              <div 
                className="absolute top-[60px] w-0.5 h-full bg-blue-500 z-[200] pointer-events-none"
                style={{ left: `calc(8rem + ${(new Date().getHours() / 24) * 100}%)` }}
              >
                <div className="absolute -top-1 -left-1 w-3 h-3 bg-blue-500 rounded-full animate-pulse"></div>
              </div>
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

"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Edit, Trash2, Eye, Calendar, MapPin, User, CheckCircle, FileText, Mail } from "lucide-react"
import { enviarPresupuestoReserva } from "@/app/actions/presupuesto-email-actions"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { getReservas, convertirReservaAPedido, cancelarReserva } from "@/app/actions/reservas-actions"
import { formatCurrency } from "@/lib/utils"
import { FamiliaSeccion } from "@/components/articulos/familia-seccion"
import { agruparPorCliente, type OrdenAgrupacion } from "@/lib/agrupar-clientes"
import { OrdenSelector } from "@/components/comunes/orden-selector"
import { confirmar } from "@/lib/confirmar"

const statusColors = {
  provisional: "bg-yellow-100 text-yellow-800",
  confirmado: "bg-blue-100 text-blue-800",
  convertida_a_pedido: "bg-green-100 text-green-800",
  expirada: "bg-gray-100 text-gray-800",
  cancelada: "bg-red-100 text-red-800",
}

const statusLabels = {
  provisional: "Provisional",
  confirmado: "Confirmado",
  convertida_a_pedido: "Convertida a Pedido",
  expirada: "Expirada",
  cancelada: "Cancelada",
}

export function ReservasList() {
  const router = useRouter()
  const [reservas, setReservas] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [convirtiendo, setConvirtiendo] = useState<string | null>(null)
  const [orden, setOrden] = useState<OrdenAgrupacion>("cliente-az")
  const [desplegados, setDesplegados] = useState<Set<string>>(new Set())
  const alternar = (clave: string) =>
    setDesplegados((prev) => {
      const n = new Set(prev)
      n.has(clave) ? n.delete(clave) : n.add(clave)
      return n
    })

  useEffect(() => {
    cargarReservas()
  }, [])

  const cargarReservas = async () => {
    setCargando(true)
    const resultado = await getReservas()
    if (resultado.success) {
      logger.log("[Reservas] Reservas cargadas:", resultado.data)
      setReservas(resultado.data)
    } else {
      console.error("[Reservas] Error cargando reservas:", resultado.error)
    }
    setCargando(false)
  }

  // Calcular total de una reserva (ya incluye IVA y extras)
  const calcularTotalReserva = (reserva: any) => {
    // Si la reserva ya tiene total calculado, usarlo
    if (reserva.total && reserva.total > 0) {
      return reserva.total
    }

    // Fallback: calcular manualmente
    if (!reserva.items_reserva || reserva.items_reserva.length === 0) return 0
    
    // Calcular días de alquiler
    const dias = Math.ceil(
      (new Date(reserva.fecha_fin).getTime() - new Date(reserva.fecha_inicio).getTime()) 
      / (1000 * 60 * 60 * 24)
    )
    
    // Sumar: cantidad × precio_unitario × días para cada artículo
    const totalItems = reserva.items_reserva.reduce((sum: number, item: any) => {
      return sum + (item.cantidad * item.precio_unitario * dias)
    }, 0)
    
    // Sumar extras si existen
    const totalExtras = (reserva.extras_reserva || []).reduce((sum: number, extra: any) => {
      return sum + (extra.subtotal || 0)
    }, 0)
    
    const subtotal = totalItems + totalExtras
    return subtotal * 1.21 // IVA 21%
  }

  const handleContactar = (telefono: string, cliente: string) => {
    const mensaje = `Hola ${cliente}, le contacto desde la empresa de alquiler...`
    window.open(`https://wa.me/${telefono.replace(/\D/g, "")}?text=${encodeURIComponent(mensaje)}`, "_blank")
  }

  const handleVerDetalles = (id: string) => {
    router.push(`/reservas/${id}`)
  }

  const handleCancelar = async (id: string) => {
    if (await confirmar("¿Está seguro de cancelar esta reserva?")) {
      const resultado = await cancelarReserva(id, "Cancelada por el usuario")
      if (resultado.success) {
        avisar("Reserva cancelada exitosamente")
        cargarReservas()
      } else {
        avisar("Error al cancelar reserva: " + resultado.error)
      }
    }
  }

  const handleConvertirAPedido = async (id: string) => {
    if (await confirmar("¿Desea convertir esta reserva en un pedido confirmado?")) {
      setConvirtiendo(id)
      const resultado = await convertirReservaAPedido(id)
      setConvirtiendo(null)

      if (resultado.success) {
        avisar("✅ Reserva convertida a pedido confirmado exitosamente")
        cargarReservas()
        router.push("/pedidos")
      } else {
        avisar("Error al convertir reserva: " + resultado.error)
      }
    }
  }

  const gruposClientes = agruparPorCliente(reservas, (r) => r.cliente_nombre, {
    orden,
    getFecha: (r) => r.fecha_inicio,
    getImporte: (r) => calcularTotalReserva(r),
  })

  if (cargando) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando reservas...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Mostrando {reservas.length} reservas</p>
        <OrdenSelector valor={orden} onChange={setOrden} />
      </div>

      <div className="space-y-4">
        {reservas.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <p className="text-muted-foreground">No hay reservas disponibles</p>
            </CardContent>
          </Card>
        ) : (
          gruposClientes.map((grupo) => (
            <FamiliaSeccion
              key={grupo.clave}
              nombre={grupo.nombre}
              total={grupo.items.length}
              abierta={desplegados.has(grupo.clave)}
              onToggle={() => alternar(grupo.clave)}
            >
            <div className="space-y-4 border-l-2 ml-2 pl-4">
          {grupo.items.map((reserva) => {
            const direccion = `${reserva.calle || ''}, ${reserva.codigo_postal || ''} ${reserva.ciudad || ''}`.trim()
            const itemsCount = reserva.items_reserva?.length || 0
            
            return (
              <Card key={reserva.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div>
                        <h3 className="font-semibold text-lg">{reserva.numero_reserva}</h3>
                        {reserva.nombre_evento && (
                          <p className="text-sm font-medium text-primary">{reserva.nombre_evento}</p>
                        )}
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <User className="w-4 h-4" />
                          <span>{reserva.cliente_nombre}</span>
                          {reserva.cliente_empresa && <span>• {reserva.cliente_empresa}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge className={statusColors[reserva.estado as keyof typeof statusColors] || "bg-gray-100 text-gray-800"}>
                        {statusLabels[reserva.estado as keyof typeof statusLabels] || reserva.estado}
                      </Badge>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleVerDetalles(reserva.id)}>
                            <Eye className="mr-2 h-4 w-4" />
                            Ver detalles
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => router.push(`/reservas/${reserva.id}/editar`)}>
                            <Edit className="mr-2 h-4 w-4" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => window.open(`/api/reservas/${reserva.id}/presupuesto`, '_blank')}>
                            <FileText className="mr-2 h-4 w-4" />
                            PDF Presupuesto
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={async () => {
                              const destino = window.prompt("¿A qué correo envío el presupuesto?", reserva.cliente_email || "")
                              if (!destino) return
                              const r = await enviarPresupuestoReserva(reserva.id, destino.trim())
                              if (r.success) toast.success(`Presupuesto enviado a ${r.email}`)
                              else toast.error(r.error || "No se pudo enviar el presupuesto")
                            }}
                          >
                            <Mail className="mr-2 h-4 w-4" />
                            Enviar por correo
                          </DropdownMenuItem>
                          {reserva.estado === "provisional" && (
                            <>
                              <DropdownMenuItem 
                                onClick={() => handleConvertirAPedido(reserva.id)}
                                disabled={convirtiendo === reserva.id}
                              >
                                <CheckCircle className="mr-2 h-4 w-4" />
                                {convirtiendo === reserva.id ? "Convirtiendo..." : "Convertir a Pedido"}
                              </DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => handleCancelar(reserva.id)}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                Cancelar Reserva
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="w-4 h-4 text-muted-foreground" />
                        <span className="font-medium">Fechas:</span>
                      </div>
                      <p className="text-sm text-muted-foreground ml-6">
                        Desde: {new Date(reserva.fecha_inicio).toLocaleDateString('es-ES')}
                      </p>
                      <p className="text-sm text-muted-foreground ml-6">
                        Hasta: {new Date(reserva.fecha_fin).toLocaleDateString('es-ES')}
                      </p>
                      {reserva.fecha_expiracion && reserva.estado === 'provisional' && (
                        <p className="text-xs text-amber-600 ml-6">
                          Expira: {new Date(reserva.fecha_expiracion).toLocaleDateString('es-ES')}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <MapPin className="w-4 h-4 text-muted-foreground" />
                        <span className="font-medium">Ubicación:</span>
                      </div>
                      <p className="text-sm text-muted-foreground ml-6">{direccion || "No especificada"}</p>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium">Total:</span>
                      </div>
                      <p className="text-lg font-bold text-primary ml-6">{formatCurrency(calcularTotalReserva(reserva))}</p>
                      <p className="text-xs text-muted-foreground ml-6">{itemsCount} artículos</p>
                    </div>
                  </div>

                  {reserva.items_reserva && reserva.items_reserva.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-medium text-sm">Artículos:</h4>
                      <div className="flex flex-wrap gap-2">
                        {reserva.items_reserva.map((item: any, index: number) => (
                          <Badge key={index} variant="outline" className="text-xs">
                            {item.articulo_nombre} x{item.cantidad}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between items-center mt-4 pt-4 border-t">
                    <div className="text-sm text-muted-foreground">
                      Contacto: {reserva.cliente_telefono || reserva.cliente_email || "No disponible"}
                    </div>
                    {reserva.cliente_telefono && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleContactar(reserva.cliente_telefono, reserva.cliente_nombre)}
                      >
                        Contactar Cliente
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
            </div>
            </FamiliaSeccion>
          ))
        )}
      </div>
    </div>
  )
}

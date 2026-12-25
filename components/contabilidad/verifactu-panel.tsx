"use client"
import { avisar } from "@/lib/avisos"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
} from "@/components/ui/dialog"
import { 
  QrCode, 
  Send, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  XCircle,
  Search,
  RefreshCw,
  Eye,
  FileText,
  Copy,
  ExternalLink
} from "lucide-react"
import { 
  getRegistrosVerifactu, 
  enviarFacturaAEAT,
  registrarFacturaVerifactu,
  getDetalleRegistroVerifactu 
} from "@/app/actions/contabilidad-actions"
import { getFacturas } from "@/app/actions/facturacion-actions"

interface VerifactuPanelProps {
  ejercicio: number
}

export function VerifactuPanel({ ejercicio }: VerifactuPanelProps) {
  const [registros, setRegistros] = useState<any[]>([])
  const [facturasNoRegistradas, setFacturasNoRegistradas] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filtroEstado, setFiltroEstado] = useState<string>("__todos__")
  const [registroSeleccionado, setRegistroSeleccionado] = useState<any | null>(null)
  const [detalleCompleto, setDetalleCompleto] = useState<any | null>(null)
  const [cargandoDetalle, setCargandoDetalle] = useState(false)
  const [busqueda, setBusqueda] = useState("")
  const [enviando, setEnviando] = useState<string | null>(null)
  const [registrando, setRegistrando] = useState<string | null>(null)

  useEffect(() => {
    cargarDatos()
  }, [ejercicio, filtroEstado])

  const cargarDatos = async () => {
    setLoading(true)
    
    const filtros: any = { ejercicio }
    if (filtroEstado && filtroEstado !== "__todos__") {
      filtros.estado = filtroEstado
    }

    const [registrosResult, facturasResult] = await Promise.all([
      getRegistrosVerifactu(filtros),
      getFacturas()
    ])

    if (registrosResult.success) {
      setRegistros(registrosResult.data || [])
    }

    // Filtrar facturas que no tienen registro Verifactu
    if (facturasResult.success && facturasResult.data) {
      const idsRegistrados = new Set(registrosResult.data?.map((r: any) => r.factura_id))
      const noRegistradas = facturasResult.data.filter(
        (f: any) => !idsRegistrados.has(f.id) && 
        new Date(f.fecha_emision).getFullYear() === ejercicio
      )
      setFacturasNoRegistradas(noRegistradas)
    }

    setLoading(false)
  }

  const handleEnviar = async (registroId: string) => {
    setEnviando(registroId)
    const result = await enviarFacturaAEAT(registroId)
    if (result.success) {
      avisar(result.message || "Factura enviada correctamente")
      cargarDatos()
    } else {
      avisar("Error: " + result.error)
    }
    setEnviando(null)
  }

  const handleRegistrar = async (facturaId: string) => {
    setRegistrando(facturaId)
    const result = await registrarFacturaVerifactu(facturaId)
    if (result.success) {
      avisar(result.message || "Factura registrada en Verifactu")
      cargarDatos()
    } else {
      avisar("Error: " + result.error)
    }
    setRegistrando(null)
  }

  const verDetalle = async (registro: any) => {
    setRegistroSeleccionado(registro)
    setCargandoDetalle(true)
    setDetalleCompleto(null)
    
    const result = await getDetalleRegistroVerifactu(registro.id)
    if (result.success && result.data) {
      setDetalleCompleto(result.data)
    }
    setCargandoDetalle(false)
  }

  const cerrarDetalle = () => {
    setRegistroSeleccionado(null)
    setDetalleCompleto(null)
  }

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case 'aceptado':
        return <Badge className="bg-green-100 text-green-700"><CheckCircle2 className="w-3 h-3 mr-1" /> Aceptado</Badge>
      case 'enviado':
        return <Badge className="bg-blue-100 text-blue-700"><Send className="w-3 h-3 mr-1" /> Enviado</Badge>
      case 'pendiente':
        return <Badge className="bg-yellow-100 text-yellow-700"><Clock className="w-3 h-3 mr-1" /> Pendiente</Badge>
      case 'rechazado':
        return <Badge className="bg-red-100 text-red-700"><XCircle className="w-3 h-3 mr-1" /> Rechazado</Badge>
      case 'error':
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" /> Error</Badge>
      default:
        return <Badge variant="outline">{estado}</Badge>
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR'
    }).format(amount)
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('es-ES')
  }

  const registrosFiltrados = registros.filter(r => {
    if (!busqueda) return true
    const search = busqueda.toLowerCase()
    return r.numero_factura?.toLowerCase().includes(search) ||
           r.nombre_destinatario?.toLowerCase().includes(search) ||
           r.nif_destinatario?.toLowerCase().includes(search)
  })

  return (
    <div className="space-y-6">
      {/* Facturas sin registrar */}
      {facturasNoRegistradas.length > 0 && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-yellow-600" />
              Facturas pendientes de registro Verifactu
            </CardTitle>
            <CardDescription>
              {facturasNoRegistradas.length} facturas del ejercicio {ejercicio} sin registro Verifactu
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {facturasNoRegistradas.slice(0, 5).map((factura: any) => (
                <div key={factura.id} className="flex items-center justify-between p-2 bg-white rounded border">
                  <div>
                    <span className="font-medium">{factura.numero_factura}</span>
                    <span className="text-sm text-muted-foreground ml-2">
                      {formatDate(factura.fecha_emision)} - {formatCurrency(factura.total)}
                    </span>
                  </div>
                  <Button 
                    size="sm" 
                    onClick={() => handleRegistrar(factura.id)}
                    disabled={registrando === factura.id}
                  >
                    {registrando === factura.id ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <><QrCode className="w-4 h-4 mr-1" /> Registrar</>
                    )}
                  </Button>
                </div>
              ))}
              {facturasNoRegistradas.length > 5 && (
                <p className="text-sm text-muted-foreground text-center">
                  Y {facturasNoRegistradas.length - 5} más...
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lista de registros Verifactu */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Registros Verifactu</CardTitle>
              <CardDescription>
                Facturas registradas y enviadas a la AEAT
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="pl-9 w-48"
                />
              </div>
              <Select value={filtroEstado} onValueChange={setFiltroEstado}>
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__todos__">Todos</SelectItem>
                  <SelectItem value="pendiente">Pendiente</SelectItem>
                  <SelectItem value="enviado">Enviado</SelectItem>
                  <SelectItem value="aceptado">Aceptado</SelectItem>
                  <SelectItem value="rechazado">Rechazado</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="icon" onClick={cargarDatos}>
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : registrosFiltrados.length === 0 ? (
            <div className="text-center py-8">
              <QrCode className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No hay registros Verifactu para mostrar</p>
              <p className="text-sm text-muted-foreground mt-1">
                Las facturas se registrarán automáticamente al emitirse
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Factura</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Destinatario</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Hash</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {registrosFiltrados.map((registro) => (
                    <TableRow key={registro.id}>
                      <TableCell className="font-medium">
                        {registro.numero_factura}
                      </TableCell>
                      <TableCell>
                        {formatDate(registro.fecha_expedicion)}
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">{registro.nombre_destinatario || 'Sin nombre'}</p>
                          <p className="text-xs text-muted-foreground">{registro.nif_destinatario || 'Sin NIF'}</p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(registro.total_factura)}
                      </TableCell>
                      <TableCell>
                        <code className="text-xs bg-muted px-1 py-0.5 rounded">
                          {registro.hash_factura?.substring(0, 8)}...
                        </code>
                      </TableCell>
                      <TableCell>
                        {getEstadoBadge(registro.estado_envio)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {registro.estado_envio === 'pendiente' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleEnviar(registro.id)}
                              disabled={enviando === registro.id}
                            >
                              {enviando === registro.id ? (
                                <RefreshCw className="w-4 h-4 animate-spin" />
                              ) : (
                                <><Send className="w-4 h-4 mr-1" /> Enviar</>
                              )}
                            </Button>
                          )}
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => verDetalle(registro)}
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Diálogo de detalles del registro */}
      <Dialog open={!!registroSeleccionado} onOpenChange={(open) => !open && cerrarDetalle()}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="w-5 h-5" />
              Detalles del Registro Verifactu
            </DialogTitle>
            <DialogDescription>
              Información completa del registro de factura para la AEAT
            </DialogDescription>
          </DialogHeader>
          
          {cargandoDetalle ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
              <span className="ml-2 text-muted-foreground">Cargando detalles...</span>
            </div>
          ) : registroSeleccionado && (
            <div className="space-y-4">
              {/* Datos de la empresa emisora */}
              {detalleCompleto?.empresa && (
                <div className="border rounded-lg p-4 bg-blue-50">
                  <h4 className="font-medium mb-2 text-blue-800">Emisor</h4>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <p className="text-muted-foreground">Empresa</p>
                      <p className="font-medium">{detalleCompleto.empresa.razon_social || detalleCompleto.empresa.nombre_empresa}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">NIF</p>
                      <p className="font-medium">{detalleCompleto.empresa.nif_empresa || detalleCompleto.empresa.nif}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Info básica de la factura */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Factura</p>
                  <p className="font-medium">{registroSeleccionado.numero_factura}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Serie</p>
                  <p className="font-medium">{registroSeleccionado.serie_factura || 'F'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Fecha</p>
                  <p className="font-medium">{formatDate(registroSeleccionado.fecha_expedicion)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Tipo</p>
                  <p className="font-medium">{registroSeleccionado.tipo_factura || 'F1'} - Factura</p>
                </div>
              </div>

              {/* Destinatario */}
              <div className="border rounded-lg p-4">
                <h4 className="font-medium mb-2">Destinatario</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Nombre/Empresa</p>
                    <p className="font-medium">{registroSeleccionado.nombre_destinatario || 'Sin nombre'}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">NIF/CIF</p>
                    <p className="font-medium">{registroSeleccionado.nif_destinatario || 'Sin NIF'}</p>
                  </div>
                  {detalleCompleto?.factura?.cliente?.email && (
                    <div>
                      <p className="text-muted-foreground">Email</p>
                      <p className="font-medium">{detalleCompleto.factura.cliente.email}</p>
                    </div>
                  )}
                  {detalleCompleto?.factura?.cliente?.telefono && (
                    <div>
                      <p className="text-muted-foreground">Teléfono</p>
                      <p className="font-medium">{detalleCompleto.factura.cliente.telefono}</p>
                    </div>
                  )}
                  {detalleCompleto?.factura?.cliente?.direccion && (
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Dirección</p>
                      <p className="font-medium">{detalleCompleto.factura.cliente.direccion}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Servicios/Conceptos */}
              {detalleCompleto?.lineas && detalleCompleto.lineas.length > 0 && (
                <div className="border rounded-lg p-4">
                  <h4 className="font-medium mb-2">Conceptos / Servicios</h4>
                  <div className="space-y-2">
                    {detalleCompleto.lineas.map((linea: any, idx: number) => (
                      <div key={idx} className="flex justify-between items-center text-sm border-b pb-2 last:border-0">
                        <div className="flex-1">
                          <p className="font-medium">{linea.concepto || linea.descripcion || linea.nombre || `Artículo ${idx + 1}`}</p>
                          {(linea.cantidad || linea.unidades) && (
                            <p className="text-muted-foreground text-xs">
                              {linea.cantidad || linea.unidades} x {formatCurrency(linea.precio_unitario || linea.precio || 0)}
                            </p>
                          )}
                        </div>
                        <p className="font-medium">{formatCurrency(linea.total || linea.importe || linea.subtotal || 0)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Descripción de la operación (si existe) */}
              {(registroSeleccionado.descripcion_operacion || detalleCompleto?.factura?.concepto) && (
                <div className="border rounded-lg p-4">
                  <h4 className="font-medium mb-2">Descripción de la operación</h4>
                  <p className="text-sm">{registroSeleccionado.descripcion_operacion || detalleCompleto?.factura?.concepto}</p>
                </div>
              )}

              {/* Desglose económico */}
              <div className="border rounded-lg p-4 bg-green-50">
                <h4 className="font-medium mb-2 text-green-800">Desglose económico</h4>
                <div className="grid grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Base Imponible</p>
                    <p className="font-medium text-lg">{formatCurrency(registroSeleccionado.base_imponible)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Tipo IVA</p>
                    <p className="font-medium text-lg">{Math.round(registroSeleccionado.tipo_iva)}%</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Cuota IVA</p>
                    <p className="font-medium text-lg">{formatCurrency(registroSeleccionado.cuota_iva)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Total Factura</p>
                    <p className="font-bold text-xl text-green-700">{formatCurrency(registroSeleccionado.total_factura)}</p>
                  </div>
                </div>
              </div>

              {/* Hash y QR */}
              <div className="border rounded-lg p-4 space-y-3 bg-gray-50">
                <h4 className="font-medium">Hash y Verificación Verifactu</h4>
                
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Hash de la factura (SHA-256)</p>
                  <div className="flex items-center gap-2">
                    <code className="text-xs bg-white border px-2 py-1 rounded flex-1 overflow-hidden text-ellipsis font-mono">
                      {registroSeleccionado.hash_factura || 'No generado'}
                    </code>
                    {registroSeleccionado.hash_factura && (
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => {
                          navigator.clipboard.writeText(registroSeleccionado.hash_factura)
                          avisar("Hash copiado al portapapeles")
                        }}
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground mb-1">Hash anterior (encadenamiento)</p>
                  <code className="text-xs bg-white border px-2 py-1 rounded block overflow-hidden text-ellipsis font-mono">
                    {registroSeleccionado.hash_anterior || 'INICIO (Primera factura de la cadena)'}
                  </code>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground mb-1">URL de verificación AEAT (QR)</p>
                  <div className="flex items-center gap-2">
                    <code className="text-xs bg-white border px-2 py-1 rounded flex-1 overflow-x-auto whitespace-nowrap font-mono">
                      {registroSeleccionado.codigo_qr || 'No generado'}
                    </code>
                    {registroSeleccionado.codigo_qr && (
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => {
                          // Nota: Esta URL es de prueba - en producción apunta a la AEAT real
                          avisar("Nota: El sistema Verifactu de la AEAT estará operativo en 2026.\n\nLa URL generada sigue el formato oficial pero el endpoint de verificación aún no está activo.")
                        }}
                        title="Ver información sobre la URL"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-amber-600 mt-1">
                    ⚠️ El sistema Verifactu de la AEAT entrará en vigor en 2026. La URL sigue el formato oficial.
                  </p>
                </div>
              </div>

              {/* Estado y metadatos */}
              <div className="flex items-center justify-between border-t pt-4">
                <div>
                  <p className="text-sm text-muted-foreground">Estado del envío</p>
                  <div className="mt-1">{getEstadoBadge(registroSeleccionado.estado_envio)}</div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">ID Registro</p>
                  <p className="font-mono text-xs">{registroSeleccionado.id_registro}</p>
                </div>
                {registroSeleccionado.csv_aeat && (
                  <div className="text-right">
                    <p className="text-sm text-muted-foreground">CSV AEAT</p>
                    <p className="font-mono font-medium">{registroSeleccionado.csv_aeat}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Info sobre el hash encadenado */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Sobre el Hash Encadenado</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Cada factura en Verifactu incluye un hash SHA-256 que se calcula usando los datos de la factura 
            y el hash de la factura anterior. Esto crea una cadena inalterable que garantiza que ninguna 
            factura puede ser modificada o eliminada sin que se detecte. El código QR permite verificar 
            la autenticidad directamente en la web de la AEAT.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { 
  Calendar, 
  AlertCircle, 
  CheckCircle, 
  XCircle,
  RefreshCw,
  FileText
} from "lucide-react"
import {
  verificarRequiereFacturacionRecurrente,
  activarFacturacionRecurrente,
  desactivarFacturacionRecurrente,
  generarFacturaPeriodo,
  getFacturasRecurrentes,
} from "@/app/actions/facturacion-recurrente-actions"

interface FacturacionRecurrenteManagerProps {
  pedidoId: string
  fechaInicio: string
  fechaFin: string
  total: number
}

export function FacturacionRecurrenteManager({
  pedidoId,
  fechaInicio,
  fechaFin,
  total,
}: FacturacionRecurrenteManagerProps) {
  const [requiere, setRequiere] = useState(false)
  const [dias, setDias] = useState(0)
  const [configuracion, setConfiguracion] = useState<any>(null)
  const [facturas, setFacturas] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [activando, setActivando] = useState(false)
  const [generando, setGenerando] = useState(false)

  // Form state
  const [frecuencia, setFrecuencia] = useState<"mensual" | "quincenal" | "semanal">("mensual")
  const [diaFacturacion, setDiaFacturacion] = useState(1)
  const [notas, setNotas] = useState("")

  useEffect(() => {
    verificarYCargar()
  }, [pedidoId])

  const verificarYCargar = async () => {
    setLoading(true)
    try {
      // Calcular días
      const diasCalculados = Math.ceil(
        (new Date(fechaFin).getTime() - new Date(fechaInicio).getTime()) / (1000 * 60 * 60 * 24)
      )
      setDias(diasCalculados)

      // Verificar si requiere facturación recurrente
      const { success, requiere: req, configuracion: conf } = await verificarRequiereFacturacionRecurrente(pedidoId)
      
      if (success) {
        setRequiere(req)
        setConfiguracion(conf)

        // Si ya tiene configuración, cargar facturas
        if (conf) {
          const resultFacturas = await getFacturasRecurrentes(conf.id)
          if (resultFacturas.success) {
            setFacturas(resultFacturas.data || [])
          }
        }
      }
    } catch (error) {
      console.error("Error verificando facturación recurrente:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleActivar = async () => {
    if (activando) return

    setActivando(true)
    try {
      const result = await activarFacturacionRecurrente({
        pedido_id: pedidoId,
        frecuencia,
        dia_facturacion: diaFacturacion,
        notas,
      })

      if (result.success) {
        alert("✅ Facturación recurrente activada correctamente")
        await verificarYCargar()
      } else {
        alert(`❌ Error: ${result.error}`)
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`)
    } finally {
      setActivando(false)
    }
  }

  const handleDesactivar = async () => {
    if (!configuracion || !confirm("¿Estás seguro de desactivar la facturación recurrente?")) return

    try {
      const result = await desactivarFacturacionRecurrente(configuracion.id)
      if (result.success) {
        alert("✅ Facturación recurrente desactivada")
        await verificarYCargar()
      } else {
        alert(`❌ Error: ${result.error}`)
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`)
    }
  }

  const handleGenerarAhora = async () => {
    if (!configuracion || generando) return

    setGenerando(true)
    try {
      const result = await generarFacturaPeriodo(configuracion.id)
      if (result.success) {
        alert("✅ Factura generada correctamente")
        await verificarYCargar()
      } else {
        alert(`❌ Error: ${result.error}`)
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`)
    } finally {
      setGenerando(false)
    }
  }

  const formatearMoneda = (valor: number) => {
    return new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency: "EUR",
    }).format(valor)
  }

  const formatearFecha = (fecha: string) => {
    return new Date(fecha).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Facturación Recurrente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Cargando...</p>
        </CardContent>
      </Card>
    )
  }

  if (!requiere) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Facturación Recurrente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Este pedido es de {dias} días. La facturación recurrente solo está disponible para pedidos de
              más de 30 días.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="w-5 h-5" />
          Facturación Recurrente
        </CardTitle>
        <CardDescription>
          Este pedido es de <strong>{dias} días</strong> (
          {formatearFecha(fechaInicio)} - {formatearFecha(fechaFin)})
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!configuracion ? (
          // Formulario para activar
          <>
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Se recomienda facturación mensual automática para este pedido largo. El total de{" "}
                <strong>{formatearMoneda(total)}</strong> se prorrateará por períodos.
              </AlertDescription>
            </Alert>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="frecuencia">Frecuencia de facturación</Label>
                <Select value={frecuencia} onValueChange={(val: any) => setFrecuencia(val)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mensual">Mensual</SelectItem>
                    <SelectItem value="quincenal">Quincenal</SelectItem>
                    <SelectItem value="semanal">Semanal</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="dia">Día de facturación (1-28)</Label>
                <Input
                  id="dia"
                  type="number"
                  min="1"
                  max="28"
                  value={diaFacturacion}
                  onChange={(e) => setDiaFacturacion(parseInt(e.target.value) || 1)}
                />
                <p className="text-sm text-muted-foreground">
                  Día del mes en que se generará cada factura automáticamente
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notas">Notas (opcional)</Label>
                <Input
                  id="notas"
                  placeholder="Ej: Cliente premium, facturar al inicio del mes"
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                />
              </div>

              <Button onClick={handleActivar} disabled={activando} className="w-full">
                {activando ? "Activando..." : "Activar Facturación Recurrente"}
              </Button>
            </div>
          </>
        ) : (
          // Vista de configuración activa
          <>
            <Alert className="border-green-500 bg-green-50">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-900">
                <strong>Facturación recurrente activa</strong>
                <br />
                Frecuencia: {configuracion.frecuencia} · Día: {configuracion.dia_facturacion} del mes
              </AlertDescription>
            </Alert>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Próxima factura</p>
                <p className="font-medium">
                  {configuracion.fecha_proxima_factura
                    ? formatearFecha(configuracion.fecha_proxima_factura)
                    : "N/A"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Última factura</p>
                <p className="font-medium">
                  {configuracion.fecha_ultima_factura
                    ? formatearFecha(configuracion.fecha_ultima_factura)
                    : "Ninguna"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Facturas generadas</p>
                <p className="font-medium">{configuracion.cantidad_facturas_generadas || 0}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Estado</p>
                <Badge variant={configuracion.activa ? "default" : "secondary"}>
                  {configuracion.activa ? "Activa" : "Inactiva"}
                </Badge>
              </div>
            </div>

            {/* Historial de facturas */}
            {facturas.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Historial de facturas generadas</h4>
                <div className="space-y-2">
                  {facturas.map((factura) => (
                    <div
                      key={factura.id}
                      className="flex items-center justify-between p-3 border rounded-lg text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="font-medium">
                            {formatearFecha(factura.periodo_inicio)} - {formatearFecha(factura.periodo_fin)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {factura.estado === "generada" ? "Generada" : factura.estado}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{formatearMoneda(factura.total || 0)}</p>
                        <p className="text-xs text-muted-foreground">IVA incl.</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                onClick={handleGenerarAhora}
                disabled={generando || !configuracion.activa}
                variant="outline"
                className="flex-1"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${generando ? "animate-spin" : ""}`} />
                Generar Ahora
              </Button>
              <Button onClick={handleDesactivar} variant="destructive" className="flex-1">
                <XCircle className="w-4 h-4 mr-2" />
                Desactivar
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

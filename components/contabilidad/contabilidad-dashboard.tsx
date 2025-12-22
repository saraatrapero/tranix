"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { 
  FileText, 
  Receipt, 
  Calculator, 
  Building2, 
  TrendingUp, 
  TrendingDown,
  AlertCircle,
  CheckCircle2,
  Clock,
  Settings,
  QrCode,
  FileCheck,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react"
import { getEstadisticasContabilidad, getConfiguracionFiscal } from "@/app/actions/contabilidad-actions"
import { VerifactuPanel } from "./verifactu-panel"
import { LibroIVAPanel } from "./libro-iva-panel"
import { ConfiguracionFiscalForm } from "./configuracion-fiscal-form"

export function ContabilidadDashboard() {
  const [ejercicio, setEjercicio] = useState(new Date().getFullYear())
  const [estadisticas, setEstadisticas] = useState<any>(null)
  const [configuracion, setConfiguracion] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState("resumen")

  useEffect(() => {
    cargarDatos()
  }, [ejercicio])

  const cargarDatos = async () => {
    setLoading(true)
    const [statsResult, configResult] = await Promise.all([
      getEstadisticasContabilidad(ejercicio),
      getConfiguracionFiscal()
    ])

    if (statsResult.success) {
      setEstadisticas(statsResult.data)
    }
    if (configResult.success) {
      setConfiguracion(configResult.data)
    }
    setLoading(false)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR'
    }).format(amount)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Contabilidad</h1>
          <p className="text-muted-foreground">
            Gestión contable y cumplimiento Verifactu
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={ejercicio}
            onChange={(e) => setEjercicio(Number(e.target.value))}
            className="px-3 py-2 border rounded-md bg-background"
          >
            {[2024, 2025, 2026, 2027].map(year => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
          {!configuracion && (
            <Badge variant="destructive" className="flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              Configurar datos fiscales
            </Badge>
          )}
        </div>
      </div>

      {/* Banner Verifactu */}
      {ejercicio >= 2026 && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <QrCode className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-blue-900">Verifactu Obligatorio</h3>
                <p className="text-sm text-blue-700 mt-1">
                  A partir de {ejercicio >= 2027 ? 'julio 2027' : 'enero 2026'} es obligatorio el uso de sistemas Verifactu 
                  para la emisión de facturas. Todas las facturas incluirán código QR y hash de verificación.
                </p>
                <div className="flex gap-2 mt-2">
                  <Badge variant="outline" className="bg-white">
                    {configuracion?.verifactu_activo ? (
                      <><CheckCircle2 className="w-3 h-3 mr-1 text-green-600" /> Verifactu Activo</>
                    ) : (
                      <><Clock className="w-3 h-3 mr-1" /> Pendiente Activar</>
                    )}
                  </Badge>
                  <Badge variant="outline" className="bg-white">
                    Modo: {configuracion?.verifactu_modo || 'test'}
                  </Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Estadísticas principales */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Facturado</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? "..." : formatCurrency(estadisticas?.total_facturado || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              {estadisticas?.num_facturas_emitidas || 0} facturas emitidas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">IVA Repercutido</CardTitle>
            <ArrowUpRight className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {loading ? "..." : formatCurrency(estadisticas?.iva_repercutido || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              IVA cobrado en ventas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">IVA Soportado</CardTitle>
            <ArrowDownRight className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {loading ? "..." : formatCurrency(estadisticas?.iva_soportado || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              {estadisticas?.num_facturas_recibidas || 0} facturas recibidas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Resultado IVA</CardTitle>
            <Calculator className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(estadisticas?.resultado_iva || 0) >= 0 ? 'text-red-600' : 'text-green-600'}`}>
              {loading ? "..." : formatCurrency(estadisticas?.resultado_iva || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              {(estadisticas?.resultado_iva || 0) >= 0 ? 'A pagar a Hacienda' : 'A compensar'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Alerta Verifactu pendientes */}
      {estadisticas?.pendientes_verifactu > 0 && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-yellow-600" />
              <div>
                <span className="font-medium text-yellow-800">
                  {estadisticas.pendientes_verifactu} facturas pendientes de enviar a la AEAT
                </span>
                <Button 
                  variant="link" 
                  className="text-yellow-700 p-0 ml-2"
                  onClick={() => setActiveTab("verifactu")}
                >
                  Ver detalles →
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs principales */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="resumen" className="flex items-center gap-2">
            <FileText className="w-4 h-4" />
            <span className="hidden sm:inline">Resumen</span>
          </TabsTrigger>
          <TabsTrigger value="verifactu" className="flex items-center gap-2">
            <QrCode className="w-4 h-4" />
            <span className="hidden sm:inline">Verifactu</span>
          </TabsTrigger>
          <TabsTrigger value="libros-iva" className="flex items-center gap-2">
            <Receipt className="w-4 h-4" />
            <span className="hidden sm:inline">Libros IVA</span>
          </TabsTrigger>
          <TabsTrigger value="configuracion" className="flex items-center gap-2">
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Configuración</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="resumen" className="space-y-4 mt-4">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Calendario fiscal */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Calendario Fiscal {ejercicio}</CardTitle>
                <CardDescription>Próximas obligaciones</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { modelo: '303', desc: 'IVA Trimestral', fecha: '20/01, 20/04, 20/07, 30/10' },
                    { modelo: '111', desc: 'Retenciones IRPF', fecha: '20/01, 20/04, 20/07, 20/10' },
                    { modelo: '115', desc: 'Retenciones alquileres', fecha: '20/01, 20/04, 20/07, 20/10' },
                    { modelo: '390', desc: 'Resumen anual IVA', fecha: '30/01' },
                  ].map((item, index) => (
                    <div key={index} className="flex items-center justify-between p-2 rounded-lg hover:bg-muted/50">
                      <div className="flex items-center gap-3">
                        <Badge variant="outline">{item.modelo}</Badge>
                        <span className="text-sm">{item.desc}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{item.fecha}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Estado Verifactu */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Estado Verifactu</CardTitle>
                <CardDescription>Cumplimiento normativo</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Configuración fiscal</span>
                    {configuracion ? (
                      <Badge className="bg-green-100 text-green-700">
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Completada
                      </Badge>
                    ) : (
                      <Badge variant="destructive">
                        <AlertCircle className="w-3 h-3 mr-1" /> Pendiente
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Certificado digital</span>
                    <Badge variant="outline">
                      <Clock className="w-3 h-3 mr-1" /> No configurado
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Modo Verifactu</span>
                    <Badge variant="outline">
                      {configuracion?.verifactu_modo === 'produccion' ? 'Producción' : 'Test'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Facturas pendientes</span>
                    <Badge variant={estadisticas?.pendientes_verifactu > 0 ? "destructive" : "outline"}>
                      {estadisticas?.pendientes_verifactu || 0}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Información Verifactu */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Sistema Verifactu - Información
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="p-4 bg-muted/50 rounded-lg">
                  <h4 className="font-medium mb-2">¿Qué es Verifactu?</h4>
                  <p className="text-sm text-muted-foreground">
                    Sistema de facturación electrónica obligatorio que envía automáticamente 
                    los registros a la Agencia Tributaria, garantizando integridad y trazabilidad.
                  </p>
                </div>
                <div className="p-4 bg-muted/50 rounded-lg">
                  <h4 className="font-medium mb-2">Requisitos</h4>
                  <ul className="text-sm text-muted-foreground space-y-1">
                    <li>• Código QR en cada factura</li>
                    <li>• Hash SHA-256 encadenado</li>
                    <li>• Envío automático a AEAT</li>
                    <li>• Certificado digital</li>
                  </ul>
                </div>
                <div className="p-4 bg-muted/50 rounded-lg">
                  <h4 className="font-medium mb-2">Fechas clave</h4>
                  <ul className="text-sm text-muted-foreground space-y-1">
                    <li>• <strong>Ene 2026:</strong> Sociedades</li>
                    <li>• <strong>Jul 2026:</strong> Autónomos</li>
                    <li>• <em>Posible aplazamiento a 2027</em></li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="verifactu" className="mt-4">
          <VerifactuPanel ejercicio={ejercicio} />
        </TabsContent>

        <TabsContent value="libros-iva" className="mt-4">
          <LibroIVAPanel ejercicio={ejercicio} />
        </TabsContent>

        <TabsContent value="configuracion" className="mt-4">
          <ConfiguracionFiscalForm 
            configuracion={configuracion} 
            onSave={() => cargarDatos()} 
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

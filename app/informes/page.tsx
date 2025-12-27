"use client"

import { useState, useEffect } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { 
  BarChart3, 
  FileText, 
  Download, 
  TrendingUp, 
  TrendingDown,
  DollarSign, 
  Package, 
  Users,
  RefreshCw,
  Calendar,
  ShoppingCart,
  Percent,
  ArrowUpRight,
  ArrowDownRight,
  FileSpreadsheet,
  Loader2,
  Truck
} from "lucide-react"
import {
  getEstadisticasGenerales,
  getIngresosPorMes,
  getArticulosMasAlquilados,
  getClientesTop,
  getInformeInventario,
  getResumenPeriodo,
  exportarInforme,
  EstadisticasGenerales,
  IngresosPorMes,
  ArticuloMasAlquilado,
  ClienteTop,
  InformeInventario,
  ResumenPeriodo
} from "@/app/actions/informes-actions"
import { InformeConductores } from "@/components/informes/informe-conductores"

export default function InformesPage() {
  const [cargando, setCargando] = useState(true)
  const [periodo, setPeriodo] = useState<'este-mes' | 'mes-anterior' | 'trimestre' | 'año'>('este-mes')
  const [estadisticas, setEstadisticas] = useState<EstadisticasGenerales | null>(null)
  const [ingresosMes, setIngresosMes] = useState<IngresosPorMes[]>([])
  const [articulosTop, setArticulosTop] = useState<ArticuloMasAlquilado[]>([])
  const [clientesTop, setClientesTop] = useState<ClienteTop[]>([])
  const [inventario, setInventario] = useState<InformeInventario | null>(null)
  const [resumenPeriodo, setResumenPeriodo] = useState<ResumenPeriodo | null>(null)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    cargarDatos()
  }, [periodo])

  const cargarDatos = async () => {
    setCargando(true)
    try {
      const [
        estadisticasRes,
        ingresosRes,
        articulosRes,
        clientesRes,
        inventarioRes,
        resumenRes
      ] = await Promise.all([
        getEstadisticasGenerales(),
        getIngresosPorMes(),
        getArticulosMasAlquilados(10),
        getClientesTop(10),
        getInformeInventario(),
        getResumenPeriodo(periodo)
      ])

      if (estadisticasRes.success) setEstadisticas(estadisticasRes.data!)
      if (ingresosRes.success) setIngresosMes(ingresosRes.data!)
      if (articulosRes.success) setArticulosTop(articulosRes.data!)
      if (clientesRes.success) setClientesTop(clientesRes.data!)
      if (inventarioRes.success) setInventario(inventarioRes.data!)
      if (resumenRes.success) setResumenPeriodo(resumenRes.data!)
    } catch (error) {
      console.error("Error cargando datos:", error)
    } finally {
      setCargando(false)
    }
  }

  const handleExportar = async (tipo: 'ventas' | 'inventario' | 'clientes' | 'completo') => {
    setExportando(true)
    try {
      const result = await exportarInforme(tipo, periodo)
      if (result.success && result.data) {
        // Crear y descargar archivo JSON
        const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `informe-${tipo}-${periodo}-${new Date().toISOString().split('T')[0]}.json`
        a.click()
        URL.revokeObjectURL(url)
      }
    } catch (error) {
      console.error("Error exportando:", error)
    } finally {
      setExportando(false)
    }
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(value)
  }

  const ComparisonBadge = ({ value }: { value: number }) => {
    if (value === 0) return null
    const isPositive = value > 0
    return (
      <Badge variant={isPositive ? "default" : "destructive"} className={`ml-2 ${isPositive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
        {isPositive ? <ArrowUpRight className="w-3 h-3 mr-1" /> : <ArrowDownRight className="w-3 h-3 mr-1" />}
        {Math.abs(value)}%
      </Badge>
    )
  }

  // Calcular el máximo para el gráfico de barras
  const maxIngreso = Math.max(...ingresosMes.map(i => i.total), 1)

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Informes</h1>
              <p className="text-muted-foreground">Análisis y reportes del negocio en tiempo real</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={cargarDatos} disabled={cargando}>
                <RefreshCw className={`w-4 h-4 mr-2 ${cargando ? 'animate-spin' : ''}`} />
                Actualizar
              </Button>
              <Button onClick={() => handleExportar('completo')} disabled={exportando}>
                {exportando ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-2" />
                )}
                Exportar Todo
              </Button>
            </div>
          </div>

          {/* Filtro de período */}
          <Card>
            <CardContent className="py-4">
              <div className="flex items-center gap-4">
                <Calendar className="w-5 h-5 text-muted-foreground" />
                <span className="font-medium">Período:</span>
                <Select value={periodo} onValueChange={(v: any) => setPeriodo(v)}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="este-mes">Este mes</SelectItem>
                    <SelectItem value="mes-anterior">Mes anterior</SelectItem>
                    <SelectItem value="trimestre">Último trimestre</SelectItem>
                    <SelectItem value="año">Este año</SelectItem>
                  </SelectContent>
                </Select>
                {resumenPeriodo && (
                  <Badge variant="outline" className="ml-auto">
                    {resumenPeriodo.periodo}
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Stats principales */}
          {cargando ? (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map(i => (
                <Card key={i}>
                  <CardContent className="p-6">
                    <div className="animate-pulse space-y-3">
                      <div className="h-4 bg-muted rounded w-1/2"></div>
                      <div className="h-8 bg-muted rounded w-3/4"></div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : estadisticas && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Ingresos del Período</CardTitle>
                  <DollarSign className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">
                    {formatCurrency(resumenPeriodo?.totalFacturado || 0)}
                  </div>
                  {resumenPeriodo && (
                    <div className="flex items-center text-xs text-muted-foreground">
                      vs período anterior
                      <ComparisonBadge value={resumenPeriodo.comparativaAnterior.facturado} />
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Pedidos</CardTitle>
                  <ShoppingCart className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-blue-600">
                    {resumenPeriodo?.totalPedidos || 0}
                  </div>
                  {resumenPeriodo && (
                    <div className="flex items-center text-xs text-muted-foreground">
                      vs período anterior
                      <ComparisonBadge value={resumenPeriodo.comparativaAnterior.pedidos} />
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Ticket Medio</CardTitle>
                  <TrendingUp className="h-4 w-4 text-purple-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-purple-600">
                    {formatCurrency(resumenPeriodo?.ticketMedio || 0)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    por pedido
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Tasa de Ocupación</CardTitle>
                  <Percent className="h-4 w-4 text-orange-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-orange-600">
                    {estadisticas.tasaOcupacion}%
                  </div>
                  <Progress value={estadisticas.tasaOcupacion} className="mt-2" />
                </CardContent>
              </Card>
            </div>
          )}

          {/* Tabs con informes detallados */}
          <Tabs defaultValue="ventas" className="space-y-4">
            <TabsList>
              <TabsTrigger value="ventas">
                <DollarSign className="w-4 h-4 mr-2" />
                Ventas
              </TabsTrigger>
              <TabsTrigger value="inventario">
                <Package className="w-4 h-4 mr-2" />
                Inventario
              </TabsTrigger>
              <TabsTrigger value="clientes">
                <Users className="w-4 h-4 mr-2" />
                Clientes
              </TabsTrigger>
              <TabsTrigger value="conductores">
                <Truck className="w-4 h-4 mr-2" />
                Conductores
              </TabsTrigger>
            </TabsList>

            {/* Tab Ventas */}
            <TabsContent value="ventas" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Gráfico de ingresos */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>Ingresos Mensuales</CardTitle>
                      <CardDescription>Evolución de ingresos por mes</CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => handleExportar('ventas')}>
                      <FileSpreadsheet className="w-4 h-4 mr-1" />
                      Exportar
                    </Button>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {ingresosMes.slice(-6).map((mes) => (
                        <div key={mes.mes} className="flex items-center gap-3">
                          <span className="w-10 text-sm font-medium text-muted-foreground">{mes.mesNombre}</span>
                          <div className="flex-1 h-8 bg-muted rounded-lg overflow-hidden">
                            <div 
                              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 flex items-center justify-end px-2 transition-all"
                              style={{ width: `${(mes.total / maxIngreso) * 100}%` }}
                            >
                              {mes.total > maxIngreso * 0.15 && (
                                <span className="text-xs text-white font-medium">
                                  {formatCurrency(mes.total)}
                                </span>
                              )}
                            </div>
                          </div>
                          {mes.total <= maxIngreso * 0.15 && (
                            <span className="text-xs text-muted-foreground w-20 text-right">
                              {formatCurrency(mes.total)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Artículos más alquilados */}
                <Card>
                  <CardHeader>
                    <CardTitle>Artículos Más Alquilados</CardTitle>
                    <CardDescription>Top 5 productos por cantidad</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {articulosTop.slice(0, 5).map((articulo, index) => (
                        <div key={articulo.id} className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${
                            index === 0 ? 'bg-yellow-500' : 
                            index === 1 ? 'bg-gray-400' : 
                            index === 2 ? 'bg-amber-600' : 'bg-blue-500'
                          }`}>
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{articulo.nombre}</p>
                            <p className="text-xs text-muted-foreground">{articulo.categoria}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold">{articulo.cantidad_total} uds</p>
                            <p className="text-xs text-muted-foreground">{formatCurrency(articulo.ingresos_total)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Tab Inventario */}
            <TabsContent value="inventario" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Total Artículos</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{inventario?.totalArticulos || 0}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Disponibles</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-600">{inventario?.articulosDisponibles || 0}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Alquilados</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-blue-600">{inventario?.articulosAlquilados || 0}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Valor Inventario</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-purple-600">{formatCurrency(inventario?.valorInventario || 0)}</div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Distribución por Categoría</CardTitle>
                    <CardDescription>Stock disponible vs total por categoría</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleExportar('inventario')}>
                    <FileSpreadsheet className="w-4 h-4 mr-1" />
                    Exportar
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {inventario?.categorias.map((cat) => (
                      <div key={cat.nombre} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{cat.nombre}</span>
                          <span className="text-muted-foreground">
                            {cat.disponibles} / {cat.cantidad} disponibles
                          </span>
                        </div>
                        <div className="h-3 bg-muted rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-green-400 to-green-600"
                            style={{ width: `${(cat.disponibles / cat.cantidad) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab Clientes */}
            <TabsContent value="clientes" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Total Clientes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{estadisticas?.totalClientes || 0}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Nuevos este Mes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-600">{estadisticas?.clientesNuevosMes || 0}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Pedidos Completados</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-blue-600">{estadisticas?.pedidosCompletados || 0}</div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Mejores Clientes</CardTitle>
                    <CardDescription>Ranking por volumen de facturación</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleExportar('clientes')}>
                    <FileSpreadsheet className="w-4 h-4 mr-1" />
                    Exportar
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-2 font-medium text-muted-foreground">#</th>
                          <th className="text-left py-3 px-2 font-medium text-muted-foreground">Cliente</th>
                          <th className="text-left py-3 px-2 font-medium text-muted-foreground">Tipo</th>
                          <th className="text-right py-3 px-2 font-medium text-muted-foreground">Pedidos</th>
                          <th className="text-right py-3 px-2 font-medium text-muted-foreground">Total Facturado</th>
                          <th className="text-right py-3 px-2 font-medium text-muted-foreground">Último Pedido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clientesTop.map((cliente, index) => (
                          <tr key={cliente.id} className="border-b last:border-0">
                            <td className="py-3 px-2">
                              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                                index === 0 ? 'bg-yellow-500' : 
                                index === 1 ? 'bg-gray-400' : 
                                index === 2 ? 'bg-amber-600' : 'bg-blue-500'
                              }`}>
                                {index + 1}
                              </div>
                            </td>
                            <td className="py-3 px-2 font-medium">{cliente.nombre}</td>
                            <td className="py-3 px-2">
                              <Badge variant="outline" className="capitalize">
                                {cliente.tipo}
                              </Badge>
                            </td>
                            <td className="py-3 px-2 text-right">{cliente.total_pedidos}</td>
                            <td className="py-3 px-2 text-right font-semibold text-green-600">
                              {formatCurrency(cliente.total_facturado)}
                            </td>
                            <td className="py-3 px-2 text-right text-muted-foreground">
                              {new Date(cliente.ultimo_pedido).toLocaleDateString('es-ES')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab Conductores */}
            <TabsContent value="conductores" className="space-y-4">
              <InformeConductores />
            </TabsContent>
          </Tabs>

          {/* Resumen general */}
          {estadisticas && (
            <Card className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950">
              <CardHeader>
                <CardTitle>Resumen General del Negocio</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center p-4 bg-white/50 dark:bg-black/20 rounded-lg">
                    <p className="text-sm text-muted-foreground">Total Facturado (Año)</p>
                    <p className="text-xl font-bold text-green-600">{formatCurrency(estadisticas.totalFacturado)}</p>
                  </div>
                  <div className="text-center p-4 bg-white/50 dark:bg-black/20 rounded-lg">
                    <p className="text-sm text-muted-foreground">Pedidos Totales</p>
                    <p className="text-xl font-bold text-blue-600">{estadisticas.totalPedidos}</p>
                  </div>
                  <div className="text-center p-4 bg-white/50 dark:bg-black/20 rounded-lg">
                    <p className="text-sm text-muted-foreground">Artículos en Stock</p>
                    <p className="text-xl font-bold text-purple-600">{estadisticas.totalArticulos}</p>
                  </div>
                  <div className="text-center p-4 bg-white/50 dark:bg-black/20 rounded-lg">
                    <p className="text-sm text-muted-foreground">Clientes Activos</p>
                    <p className="text-xl font-bold text-orange-600">{estadisticas.totalClientes}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  )
}

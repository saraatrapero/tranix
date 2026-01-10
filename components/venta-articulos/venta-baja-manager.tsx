"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
  Search, 
  ShoppingCart, 
  Trash2, 
  Package, 
  Euro, 
  TrendingUp, 
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  History,
  Calendar,
  Filter,
  Loader2,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react"
import Image from "next/image"
import { 
  getArticulosParaVentaBaja, 
  registrarVentaArticulo, 
  registrarBajaArticulo,
  getHistorialMovimientos,
  getResumenVentasBajas,
  getCategoriasArticulos
} from "@/app/actions/venta-baja-articulos-actions"
import { getClientes } from "@/app/actions/clientes-actions"
import { useToast } from "@/hooks/use-toast"

export function VentaBajaArticulosManager() {
  const [articulos, setArticulos] = useState<any[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [categorias, setCategorias] = useState<string[]>([])
  const [historial, setHistorial] = useState<any[]>([])
  const [resumen, setResumen] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [procesando, setProcesando] = useState(false)
  
  // Filtros
  const [searchQuery, setSearchQuery] = useState("")
  const [categoriaFiltro, setCategoriaFiltro] = useState("todas")
  const [soloAmortizados, setSoloAmortizados] = useState(false)
  
  // Modales
  const [ventaModalOpen, setVentaModalOpen] = useState(false)
  const [bajaModalOpen, setBajaModalOpen] = useState(false)
  const [articuloSeleccionado, setArticuloSeleccionado] = useState<any>(null)
  
  // Form venta
  const [ventaForm, setVentaForm] = useState({
    cantidad: 1,
    precio_venta: 0,
    cliente_id: "",
    cliente_nombre: "",
    fecha: new Date().toISOString().split('T')[0],
    notas: "",
    entidad_id: ""
  })
  
  // Form baja
  const [bajaForm, setBajaForm] = useState({
    cantidad: 1,
    tipo_baja: "baja" as 'baja' | 'perdida' | 'donacion' | 'rotura',
    motivo: "",
    fecha: new Date().toISOString().split('T')[0],
    notas: "",
    entidad_id: ""
  })
  
  const { toast } = useToast()

  useEffect(() => {
    cargarDatos()
  }, [searchQuery, categoriaFiltro, soloAmortizados])

  const cargarDatos = async () => {
    setLoading(true)
    try {
      const [articulosRes, clientesRes, categoriasRes, historialRes, resumenRes] = await Promise.all([
        getArticulosParaVentaBaja({
          search: searchQuery,
          categoria: categoriaFiltro,
          soloAmortizados
        }),
        getClientes({}),
        getCategoriasArticulos(),
        getHistorialMovimientos({ limit: 20 }),
        getResumenVentasBajas()
      ])

      if (articulosRes.success) setArticulos(articulosRes.data || [])
      if (clientesRes.success) setClientes(clientesRes.data || [])
      if (categoriasRes.success) setCategorias(categoriasRes.data || [])
      if (historialRes.success) setHistorial(historialRes.data || [])
      if (resumenRes.success) setResumen(resumenRes.data)
    } catch (error) {
      console.error("[VentaBajaManager] Error:", error)
    } finally {
      setLoading(false)
    }
  }

  const abrirModalVenta = (articulo: any) => {
    setArticuloSeleccionado(articulo)
    setVentaForm({
      cantidad: 1,
      precio_venta: articulo.valor_residual || articulo.coste_original || 0,
      cliente_id: "",
      cliente_nombre: "",
      fecha: new Date().toISOString().split('T')[0],
      notas: "",
      entidad_id: ""
    })
    setVentaModalOpen(true)
  }

  const abrirModalBaja = (articulo: any) => {
    setArticuloSeleccionado(articulo)
    setBajaForm({
      cantidad: 1,
      tipo_baja: "baja",
      motivo: "",
      fecha: new Date().toISOString().split('T')[0],
      notas: "",
      entidad_id: ""
    })
    setBajaModalOpen(true)
  }

  const procesarVenta = async () => {
    if (!articuloSeleccionado) return

    if (ventaForm.cantidad <= 0) {
      toast({ title: "Error", description: "La cantidad debe ser mayor a 0", variant: "destructive" })
      return
    }

    if (ventaForm.precio_venta < 0) {
      toast({ title: "Error", description: "El precio no puede ser negativo", variant: "destructive" })
      return
    }

    setProcesando(true)
    try {
      const result = await registrarVentaArticulo({
        articulo_id: articuloSeleccionado.id,
        entidad_id: ventaForm.entidad_id || undefined,
        cantidad: ventaForm.cantidad,
        precio_venta: ventaForm.precio_venta,
        cliente_id: ventaForm.cliente_id || undefined,
        cliente_nombre: ventaForm.cliente_nombre || undefined,
        fecha: ventaForm.fecha,
        notas: ventaForm.notas
      })

      if (result.success) {
        const beneficio = result.data?.beneficio_perdida || 0
        toast({ 
          title: "Venta registrada", 
          description: `Artículo vendido. ${beneficio >= 0 ? 'Beneficio' : 'Pérdida'}: €${Math.abs(beneficio).toFixed(2)}`
        })
        setVentaModalOpen(false)
        setArticuloSeleccionado(null)
        cargarDatos()
      } else {
        toast({ title: "Error", description: result.error, variant: "destructive" })
      }
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setProcesando(false)
    }
  }

  const procesarBaja = async () => {
    if (!articuloSeleccionado) return

    if (bajaForm.cantidad <= 0) {
      toast({ title: "Error", description: "La cantidad debe ser mayor a 0", variant: "destructive" })
      return
    }

    if (!bajaForm.motivo.trim()) {
      toast({ title: "Error", description: "Debes especificar un motivo", variant: "destructive" })
      return
    }

    setProcesando(true)
    try {
      const result = await registrarBajaArticulo({
        articulo_id: articuloSeleccionado.id,
        entidad_id: bajaForm.entidad_id || undefined,
        cantidad: bajaForm.cantidad,
        tipo_baja: bajaForm.tipo_baja,
        motivo: bajaForm.motivo,
        fecha: bajaForm.fecha,
        notas: bajaForm.notas
      })

      if (result.success) {
        toast({ 
          title: "Baja registrada", 
          description: `Artículo dado de baja. Pérdida: €${(result.data?.perdida || 0).toFixed(2)}`
        })
        setBajaModalOpen(false)
        setArticuloSeleccionado(null)
        cargarDatos()
      } else {
        toast({ title: "Error", description: result.error, variant: "destructive" })
      }
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setProcesando(false)
    }
  }

  const calcularPrevisualizacion = () => {
    if (!articuloSeleccionado) return { beneficio: 0, tipo: 'neutro' }
    
    const valorResidualUnitario = articuloSeleccionado.valor_residual / (articuloSeleccionado.stock_total || 1)
    const valorResidualVendido = valorResidualUnitario * ventaForm.cantidad
    const beneficio = ventaForm.precio_venta - valorResidualVendido
    
    return {
      beneficio,
      tipo: beneficio > 0 ? 'beneficio' : beneficio < 0 ? 'perdida' : 'neutro',
      valorResidual: valorResidualVendido
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const preview = calcularPrevisualizacion()

  return (
    <div className="space-y-6">
      {/* Resumen de estadísticas */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Artículos Vendidos</p>
                <p className="text-2xl font-bold">{resumen?.articulos_vendidos || 0}</p>
              </div>
              <ShoppingCart className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Ingresos Ventas</p>
                <p className="text-2xl font-bold text-green-600">€{(resumen?.ingresos_ventas || 0).toFixed(2)}</p>
              </div>
              <ArrowUpRight className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Artículos Baja</p>
                <p className="text-2xl font-bold">{resumen?.articulos_dados_baja || 0}</p>
              </div>
              <Trash2 className="w-8 h-8 text-red-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Pérdidas Bajas</p>
                <p className="text-2xl font-bold text-red-600">€{(resumen?.perdidas_bajas || 0).toFixed(2)}</p>
              </div>
              <ArrowDownRight className="w-8 h-8 text-red-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Balance Neto</p>
                <p className={`text-2xl font-bold ${(resumen?.beneficio_neto || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  €{(resumen?.beneficio_neto || 0).toFixed(2)}
                </p>
              </div>
              {(resumen?.beneficio_neto || 0) >= 0 ? (
                <TrendingUp className="w-8 h-8 text-green-500" />
              ) : (
                <TrendingDown className="w-8 h-8 text-red-500" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="articulos" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="articulos">
            <Package className="w-4 h-4 mr-2" />
            Artículos
          </TabsTrigger>
          <TabsTrigger value="ventas">
            <ShoppingCart className="w-4 h-4 mr-2" />
            Vender
          </TabsTrigger>
          <TabsTrigger value="bajas">
            <Trash2 className="w-4 h-4 mr-2" />
            Dar de Baja
          </TabsTrigger>
          <TabsTrigger value="historial">
            <History className="w-4 h-4 mr-2" />
            Historial
          </TabsTrigger>
        </TabsList>

        <TabsContent value="articulos" className="space-y-4">
          {/* Filtros */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[200px]">
                  <Label>Buscar artículo</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="Nombre o código..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <div className="w-48">
                  <Label>Categoría</Label>
                  <Select value={categoriaFiltro} onValueChange={setCategoriaFiltro}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas las categorías</SelectItem>
                      {categorias.map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 pt-6">
                  <input
                    type="checkbox"
                    id="soloAmortizados"
                    checked={soloAmortizados}
                    onChange={(e) => setSoloAmortizados(e.target.checked)}
                    className="rounded"
                  />
                  <Label htmlFor="soloAmortizados" className="cursor-pointer">
                    Solo amortizados
                  </Label>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Lista de artículos */}
          <Card>
            <CardHeader>
              <CardTitle>Selecciona un artículo para vender o dar de baja</CardTitle>
              <CardDescription>
                {articulos.length} artículos disponibles
              </CardDescription>
            </CardHeader>
            <CardContent>
              {articulos.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No hay artículos disponibles con los filtros seleccionados</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Artículo</TableHead>
                      <TableHead>Stock</TableHead>
                      <TableHead>Coste Original</TableHead>
                      <TableHead>Amortizado</TableHead>
                      <TableHead>Valor Residual</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {articulos.map((articulo) => (
                      <TableRow key={articulo.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 relative flex-shrink-0 bg-muted rounded overflow-hidden">
                              {articulo.imagenes?.[0] ? (
                                <Image
                                  src={articulo.imagenes[0]}
                                  alt={articulo.nombre}
                                  fill
                                  className="object-cover"
                                  unoptimized
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <Package className="w-6 h-6 text-muted-foreground" />
                                </div>
                              )}
                            </div>
                            <div>
                              <p className="font-medium">{articulo.nombre}</p>
                              <p className="text-sm text-muted-foreground">{articulo.codigo}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {articulo.stock_disponible}/{articulo.stock_total}
                          </Badge>
                        </TableCell>
                        <TableCell>€{(articulo.coste_original || 0).toFixed(2)}</TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <Progress 
                              value={Math.min(100, articulo.porcentaje_amortizado || 0)} 
                              className="h-2 w-20" 
                            />
                            <p className="text-xs text-muted-foreground">
                              {(articulo.porcentaje_amortizado || 0).toFixed(0)}%
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className={articulo.esta_amortizado ? "text-green-600" : "text-orange-600"}>
                            €{(articulo.valor_residual || 0).toFixed(2)}
                          </span>
                        </TableCell>
                        <TableCell>
                          {articulo.esta_amortizado ? (
                            <Badge className="bg-green-500">Amortizado</Badge>
                          ) : (
                            <Badge variant="secondary">En progreso</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => abrirModalVenta(articulo)}
                            >
                              <ShoppingCart className="w-4 h-4 mr-1" />
                              Vender
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => abrirModalBaja(articulo)}
                            >
                              <Trash2 className="w-4 h-4 mr-1" />
                              Baja
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Pestaña Vender - Lista filtrada para venta */}
        <TabsContent value="ventas" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-green-600" />
                Vender Artículos
              </CardTitle>
              <CardDescription>
                Selecciona un artículo para registrar su venta
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar artículo para vender..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              {articulos.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No hay artículos disponibles para vender</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {articulos.map((articulo) => (
                    <Card key={articulo.id} className="cursor-pointer hover:border-green-500 transition-colors" onClick={() => abrirModalVenta(articulo)}>
                      <CardContent className="pt-4">
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-16 relative flex-shrink-0 bg-muted rounded overflow-hidden">
                            {articulo.imagenes?.[0] ? (
                              <Image
                                src={articulo.imagenes[0]}
                                alt={articulo.nombre}
                                fill
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Package className="w-8 h-8 text-muted-foreground" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{articulo.nombre}</p>
                            <p className="text-sm text-muted-foreground">{articulo.codigo}</p>
                            <div className="flex items-center justify-between mt-2">
                              <Badge variant="outline">Stock: {articulo.stock_disponible}</Badge>
                              <span className="text-green-600 font-medium">€{(articulo.valor_residual || 0).toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                        <Button className="w-full mt-3" size="sm" onClick={(e) => { e.stopPropagation(); abrirModalVenta(articulo) }}>
                          <ShoppingCart className="w-4 h-4 mr-2" />
                          Vender
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Pestaña Bajas - Lista filtrada para dar de baja */}
        <TabsContent value="bajas" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-600" />
                Dar de Baja Artículos
              </CardTitle>
              <CardDescription>
                Selecciona un artículo para registrar su baja (rotura, pérdida, donación, etc.)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar artículo para dar de baja..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              {articulos.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No hay artículos disponibles</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {articulos.map((articulo) => (
                    <Card key={articulo.id} className="cursor-pointer hover:border-red-500 transition-colors" onClick={() => abrirModalBaja(articulo)}>
                      <CardContent className="pt-4">
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-16 relative flex-shrink-0 bg-muted rounded overflow-hidden">
                            {articulo.imagenes?.[0] ? (
                              <Image
                                src={articulo.imagenes[0]}
                                alt={articulo.nombre}
                                fill
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Package className="w-8 h-8 text-muted-foreground" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{articulo.nombre}</p>
                            <p className="text-sm text-muted-foreground">{articulo.codigo}</p>
                            <div className="flex items-center justify-between mt-2">
                              <Badge variant="outline">Stock: {articulo.stock_disponible}</Badge>
                              <span className="text-orange-600 font-medium">Valor: €{(articulo.valor_residual || 0).toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                        <Button className="w-full mt-3" size="sm" variant="destructive" onClick={(e) => { e.stopPropagation(); abrirModalBaja(articulo) }}>
                          <Trash2 className="w-4 h-4 mr-2" />
                          Dar de Baja
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="historial">
          <Card>
            <CardHeader>
              <CardTitle>Historial de Ventas y Bajas</CardTitle>
              <CardDescription>Últimos movimientos registrados</CardDescription>
            </CardHeader>
            <CardContent>
              {historial.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <History className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No hay movimientos registrados</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Artículo</TableHead>
                      <TableHead>Cantidad</TableHead>
                      <TableHead>Precio/Valor</TableHead>
                      <TableHead>Beneficio/Pérdida</TableHead>
                      <TableHead>Motivo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historial.map((mov) => (
                      <TableRow key={mov.id}>
                        <TableCell>{new Date(mov.fecha).toLocaleDateString('es-ES')}</TableCell>
                        <TableCell>
                          <Badge variant={mov.tipo === 'venta' ? 'default' : 'destructive'}>
                            {mov.tipo === 'venta' ? 'Venta' : 
                             mov.tipo === 'baja' ? 'Baja' :
                             mov.tipo === 'perdida' ? 'Pérdida' :
                             mov.tipo === 'donacion' ? 'Donación' : 'Rotura'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{mov.articulos?.nombre || 'N/A'}</p>
                            <p className="text-xs text-muted-foreground">{mov.articulos?.codigo || ''}</p>
                          </div>
                        </TableCell>
                        <TableCell>{mov.cantidad}</TableCell>
                        <TableCell>€{(mov.precio_venta || 0).toFixed(2)}</TableCell>
                        <TableCell>
                          <span className={(mov.beneficio_perdida || 0) >= 0 ? 'text-green-600' : 'text-red-600'}>
                            {(mov.beneficio_perdida || 0) >= 0 ? '+' : ''}€{(mov.beneficio_perdida || 0).toFixed(2)}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate">{mov.motivo}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal de Venta */}
      <Dialog open={ventaModalOpen} onOpenChange={setVentaModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5" />
              Vender Artículo
            </DialogTitle>
            <DialogDescription>
              Registra la venta de {articuloSeleccionado?.nombre}
            </DialogDescription>
          </DialogHeader>

          {articuloSeleccionado && (
            <div className="space-y-4">
              {/* Info del artículo */}
              <div className="flex items-center gap-4 p-4 bg-muted rounded-lg">
                <div className="w-16 h-16 relative bg-background rounded overflow-hidden">
                  {articuloSeleccionado.imagenes?.[0] ? (
                    <Image
                      src={articuloSeleccionado.imagenes[0]}
                      alt={articuloSeleccionado.nombre}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package className="w-8 h-8 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-medium">{articuloSeleccionado.nombre}</p>
                  <p className="text-sm text-muted-foreground">{articuloSeleccionado.codigo}</p>
                  <div className="flex items-center gap-4 mt-1 text-sm">
                    <span>Stock: {articuloSeleccionado.stock_disponible}</span>
                    <span>Valor residual: €{(articuloSeleccionado.valor_residual || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Seleccionar entidad específica si hay */}
              {articuloSeleccionado.entidades?.length > 0 && (
                <div className="space-y-2">
                  <Label>Unidad específica (opcional)</Label>
                  <Select 
                    value={ventaForm.entidad_id || "cualquiera"} 
                    onValueChange={(v) => setVentaForm({...ventaForm, entidad_id: v === "cualquiera" ? "" : v})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar unidad..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cualquiera">Cualquier unidad</SelectItem>
                      {articuloSeleccionado.entidades.map((ent: any) => (
                        <SelectItem key={ent.id} value={ent.id}>
                          {ent.codigo_unico}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Cantidad</Label>
                  <Input
                    type="number"
                    min={1}
                    max={articuloSeleccionado.stock_disponible}
                    value={ventaForm.cantidad}
                    onChange={(e) => setVentaForm({...ventaForm, cantidad: parseInt(e.target.value) || 1})}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Precio de venta (€)</Label>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={ventaForm.precio_venta}
                    onChange={(e) => setVentaForm({...ventaForm, precio_venta: parseFloat(e.target.value) || 0})}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Cliente</Label>
                <Select 
                  value={ventaForm.cliente_id} 
                  onValueChange={(v) => {
                    const cliente = clientes.find(c => c.id === v)
                    setVentaForm({
                      ...ventaForm, 
                      cliente_id: v === "sin-cliente" ? "" : v,
                      cliente_nombre: cliente ? `${cliente.nombre} ${cliente.apellidos || ''}`.trim() : ''
                    })
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar cliente..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sin-cliente">Sin cliente</SelectItem>
                    {clientes.map((cli) => (
                      <SelectItem key={cli.id} value={cli.id}>
                        {cli.nombre} {cli.apellidos || ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Fecha</Label>
                <Input
                  type="date"
                  value={ventaForm.fecha}
                  onChange={(e) => setVentaForm({...ventaForm, fecha: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label>Notas</Label>
                <Textarea
                  placeholder="Notas adicionales..."
                  value={ventaForm.notas}
                  onChange={(e) => setVentaForm({...ventaForm, notas: e.target.value})}
                />
              </div>

              {/* Previsualización */}
              <Alert className={
                preview.tipo === 'beneficio' ? 'border-green-500 bg-green-50' :
                preview.tipo === 'perdida' ? 'border-red-500 bg-red-50' :
                'border-gray-300'
              }>
                {preview.tipo === 'beneficio' ? (
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                ) : preview.tipo === 'perdida' ? (
                  <XCircle className="h-4 w-4 text-red-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                <AlertDescription className={
                  preview.tipo === 'beneficio' ? 'text-green-800' :
                  preview.tipo === 'perdida' ? 'text-red-800' : ''
                }>
                  <strong>
                    {preview.tipo === 'beneficio' ? 'Beneficio estimado: ' :
                     preview.tipo === 'perdida' ? 'Pérdida estimada: ' :
                     'Balance: '}
                  </strong>
                  €{Math.abs(preview.beneficio).toFixed(2)}
                  <span className="text-sm ml-2">
                    (Valor residual: €{(preview.valorResidual || 0).toFixed(2)})
                  </span>
                </AlertDescription>
              </Alert>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setVentaModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={procesarVenta} disabled={procesando}>
              {procesando ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShoppingCart className="w-4 h-4 mr-2" />}
              Registrar Venta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Baja */}
      <Dialog open={bajaModalOpen} onOpenChange={setBajaModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-red-500" />
              Dar de Baja Artículo
            </DialogTitle>
            <DialogDescription>
              Registra la baja de {articuloSeleccionado?.nombre}
            </DialogDescription>
          </DialogHeader>

          {articuloSeleccionado && (
            <div className="space-y-4">
              {/* Info del artículo */}
              <div className="flex items-center gap-4 p-4 bg-muted rounded-lg">
                <div className="w-16 h-16 relative bg-background rounded overflow-hidden">
                  {articuloSeleccionado.imagenes?.[0] ? (
                    <Image
                      src={articuloSeleccionado.imagenes[0]}
                      alt={articuloSeleccionado.nombre}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package className="w-8 h-8 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-medium">{articuloSeleccionado.nombre}</p>
                  <p className="text-sm text-muted-foreground">{articuloSeleccionado.codigo}</p>
                  <div className="flex items-center gap-4 mt-1 text-sm">
                    <span>Stock: {articuloSeleccionado.stock_disponible}</span>
                    <span className="text-red-600">Pérdida: €{(articuloSeleccionado.valor_residual || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Seleccionar entidad específica si hay */}
              {articuloSeleccionado.entidades?.length > 0 && (
                <div className="space-y-2">
                  <Label>Unidad específica (opcional)</Label>
                  <Select 
                    value={bajaForm.entidad_id || "cualquiera"} 
                    onValueChange={(v) => setBajaForm({...bajaForm, entidad_id: v === "cualquiera" ? "" : v})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar unidad..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cualquiera">Cualquier unidad</SelectItem>
                      {articuloSeleccionado.entidades.map((ent: any) => (
                        <SelectItem key={ent.id} value={ent.id}>
                          {ent.codigo_unico}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Cantidad</Label>
                  <Input
                    type="number"
                    min={1}
                    max={articuloSeleccionado.stock_disponible}
                    value={bajaForm.cantidad}
                    onChange={(e) => setBajaForm({...bajaForm, cantidad: parseInt(e.target.value) || 1})}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Tipo de baja</Label>
                  <Select 
                    value={bajaForm.tipo_baja} 
                    onValueChange={(v: any) => setBajaForm({...bajaForm, tipo_baja: v})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="baja">Baja general</SelectItem>
                      <SelectItem value="rotura">Rotura</SelectItem>
                      <SelectItem value="perdida">Pérdida/Extravío</SelectItem>
                      <SelectItem value="donacion">Donación</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Motivo *</Label>
                <Textarea
                  placeholder="Describe el motivo de la baja..."
                  value={bajaForm.motivo}
                  onChange={(e) => setBajaForm({...bajaForm, motivo: e.target.value})}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Fecha</Label>
                <Input
                  type="date"
                  value={bajaForm.fecha}
                  onChange={(e) => setBajaForm({...bajaForm, fecha: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label>Notas adicionales</Label>
                <Textarea
                  placeholder="Notas adicionales..."
                  value={bajaForm.notas}
                  onChange={(e) => setBajaForm({...bajaForm, notas: e.target.value})}
                />
              </div>

              {/* Aviso de pérdida */}
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Esta acción registrará una pérdida de <strong>€{(
                    (articuloSeleccionado.valor_residual || 0) / (articuloSeleccionado.stock_total || 1) * bajaForm.cantidad
                  ).toFixed(2)}</strong> en contabilidad.
                </AlertDescription>
              </Alert>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setBajaModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={procesarBaja} disabled={procesando}>
              {procesando ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Confirmar Baja
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

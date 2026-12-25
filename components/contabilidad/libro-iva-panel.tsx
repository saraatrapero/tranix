"use client"
import { avisar } from "@/lib/avisos"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { 
  FileText, 
  Receipt, 
  Plus, 
  Download,
  RefreshCw,
  Calculator,
  TrendingUp,
  TrendingDown,
  Upload,
  Calendar,
  Check,
  X
} from "lucide-react"
import { 
  getLibroIVAEmitidas, 
  getLibroIVARecibidas,
  getResumenIVA,
  registrarFacturaRecibida
} from "@/app/actions/contabilidad-actions"

interface LibroIVAPanelProps {
  ejercicio: number
}

const MESES = [
  { value: "01", label: "Enero", short: "Ene" },
  { value: "02", label: "Febrero", short: "Feb" },
  { value: "03", label: "Marzo", short: "Mar" },
  { value: "04", label: "Abril", short: "Abr" },
  { value: "05", label: "Mayo", short: "May" },
  { value: "06", label: "Junio", short: "Jun" },
  { value: "07", label: "Julio", short: "Jul" },
  { value: "08", label: "Agosto", short: "Ago" },
  { value: "09", label: "Septiembre", short: "Sep" },
  { value: "10", label: "Octubre", short: "Oct" },
  { value: "11", label: "Noviembre", short: "Nov" },
  { value: "12", label: "Diciembre", short: "Dic" },
]

export function LibroIVAPanel({ ejercicio }: LibroIVAPanelProps) {
  const [activeTab, setActiveTab] = useState("emitidas")
  const [mesesSeleccionados, setMesesSeleccionados] = useState<string[]>([])
  const [emitidas, setEmitidas] = useState<any[]>([])
  const [recibidas, setRecibidas] = useState<any[]>([])
  const [resumen, setResumen] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [popoverOpen, setPopoverOpen] = useState(false)

  // Form para nueva factura recibida
  const [nuevaFactura, setNuevaFactura] = useState({
    fecha_expedicion: new Date().toISOString().split('T')[0],
    fecha_recepcion: new Date().toISOString().split('T')[0],
    numero_factura: "",
    nif_proveedor: "",
    nombre_proveedor: "",
    base_imponible: 0,
    tipo_iva: 21,
    total_factura: 0
  })

  useEffect(() => {
    cargarDatos()
  }, [ejercicio, mesesSeleccionados])

  const cargarDatos = async () => {
    setLoading(true)
    
    // Si no hay meses seleccionados, cargar todo el año
    const periodoParam = mesesSeleccionados.length > 0 ? mesesSeleccionados.join(",") : undefined
    
    const [emitidasResult, recibidasResult, resumenResult] = await Promise.all([
      getLibroIVAEmitidas(ejercicio, periodoParam),
      getLibroIVARecibidas(ejercicio, periodoParam),
      getResumenIVA(ejercicio, periodoParam)
    ])

    if (emitidasResult.success) setEmitidas(emitidasResult.data || [])
    if (recibidasResult.success) setRecibidas(recibidasResult.data || [])
    if (resumenResult.success) setResumen(resumenResult.data)
    
    setLoading(false)
  }

  const toggleMes = (mes: string) => {
    setMesesSeleccionados(prev => 
      prev.includes(mes) 
        ? prev.filter(m => m !== mes) 
        : [...prev, mes].sort()
    )
  }

  const seleccionarTodos = () => {
    setMesesSeleccionados(MESES.map(m => m.value))
  }

  const limpiarSeleccion = () => {
    setMesesSeleccionados([])
  }

  const seleccionarTrimestre = (trimestre: number) => {
    const mesesTrimestre = MESES.slice((trimestre - 1) * 3, trimestre * 3).map(m => m.value)
    setMesesSeleccionados(mesesTrimestre)
  }

  const getMesesLabel = () => {
    if (mesesSeleccionados.length === 0) return "Todo el año"
    if (mesesSeleccionados.length === 12) return "Todo el año"
    if (mesesSeleccionados.length === 1) {
      return MESES.find(m => m.value === mesesSeleccionados[0])?.label || ""
    }
    if (mesesSeleccionados.length <= 3) {
      return mesesSeleccionados.map(m => MESES.find(mes => mes.value === m)?.short).join(", ")
    }
    return `${mesesSeleccionados.length} meses`
  }

  const handleNuevaFacturaChange = (field: string, value: any) => {
    setNuevaFactura(prev => {
      const updated = { ...prev, [field]: value }
      // Recalcular total cuando cambian base o tipo IVA
      if (field === 'base_imponible' || field === 'tipo_iva') {
        const base = field === 'base_imponible' ? value : prev.base_imponible
        const iva = field === 'tipo_iva' ? value : prev.tipo_iva
        updated.total_factura = base + (base * iva / 100)
      }
      return updated
    })
  }

  const handleGuardarFactura = async () => {
    if (!nuevaFactura.numero_factura || !nuevaFactura.nif_proveedor || !nuevaFactura.nombre_proveedor) {
      avisar("Por favor, complete todos los campos obligatorios")
      return
    }

    setGuardando(true)
    const cuotaIva = nuevaFactura.base_imponible * nuevaFactura.tipo_iva / 100
    
    const result = await registrarFacturaRecibida({
      ...nuevaFactura,
      cuota_iva_soportado: cuotaIva
    })

    if (result.success) {
      setDialogOpen(false)
      setNuevaFactura({
        fecha_expedicion: new Date().toISOString().split('T')[0],
        fecha_recepcion: new Date().toISOString().split('T')[0],
        numero_factura: "",
        nif_proveedor: "",
        nombre_proveedor: "",
        base_imponible: 0,
        tipo_iva: 21,
        total_factura: 0
      })
      cargarDatos()
    } else {
      avisar("Error: " + result.error)
    }
    setGuardando(false)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR'
    }).format(amount || 0)
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('es-ES')
  }

  return (
    <div className="space-y-6">
      {/* Resumen IVA */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              IVA Repercutido
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {formatCurrency(resumen?.iva_repercutido || 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {resumen?.num_facturas_emitidas || 0} facturas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              IVA Soportado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {formatCurrency(resumen?.iva_soportado || 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {resumen?.num_facturas_recibidas || 0} facturas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Resultado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(resumen?.resultado || 0) >= 0 ? 'text-red-600' : 'text-green-600'}`}>
              {formatCurrency(resumen?.resultado || 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {(resumen?.resultado || 0) >= 0 ? 'A ingresar' : 'A compensar'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Período
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-between">
                  <span className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    {getMesesLabel()}
                  </span>
                  {mesesSeleccionados.length > 0 && mesesSeleccionados.length < 12 && (
                    <Badge variant="secondary" className="ml-2">
                      {mesesSeleccionados.length}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4" align="end">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium">Seleccionar meses</h4>
                    <div className="flex gap-1">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={seleccionarTodos}
                        className="h-7 text-xs"
                      >
                        Todos
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={limpiarSeleccion}
                        className="h-7 text-xs"
                      >
                        Ninguno
                      </Button>
                    </div>
                  </div>
                  
                  {/* Botones de trimestre */}
                  <div className="flex gap-2">
                    {[1, 2, 3, 4].map(t => (
                      <Button
                        key={t}
                        variant="outline"
                        size="sm"
                        onClick={() => seleccionarTrimestre(t)}
                        className="flex-1 h-8 text-xs"
                      >
                        Q{t}
                      </Button>
                    ))}
                  </div>

                  {/* Grid de meses */}
                  <div className="grid grid-cols-3 gap-2">
                    {MESES.map(mes => (
                      <label
                        key={mes.value}
                        className={`flex items-center gap-2 p-2 rounded-md border cursor-pointer transition-colors ${
                          mesesSeleccionados.includes(mes.value)
                            ? 'bg-primary/10 border-primary'
                            : 'hover:bg-muted'
                        }`}
                      >
                        <Checkbox
                          checked={mesesSeleccionados.includes(mes.value)}
                          onCheckedChange={() => toggleMes(mes.value)}
                        />
                        <span className="text-sm">{mes.short}</span>
                      </label>
                    ))}
                  </div>

                  {/* Meses seleccionados */}
                  {mesesSeleccionados.length > 0 && (
                    <div className="pt-2 border-t">
                      <p className="text-xs text-muted-foreground mb-2">
                        Seleccionados: {mesesSeleccionados.length} {mesesSeleccionados.length === 1 ? 'mes' : 'meses'}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {mesesSeleccionados.map(m => (
                          <Badge 
                            key={m} 
                            variant="secondary"
                            className="cursor-pointer hover:bg-destructive hover:text-destructive-foreground"
                            onClick={() => toggleMes(m)}
                          >
                            {MESES.find(mes => mes.value === m)?.short}
                            <X className="w-3 h-3 ml-1" />
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </CardContent>
        </Card>
      </div>

      {/* Tabs de libros */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="emitidas" className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Facturas Emitidas
              <Badge variant="secondary">{emitidas.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="recibidas" className="flex items-center gap-2">
              <TrendingDown className="w-4 h-4" />
              Facturas Recibidas
              <Badge variant="secondary">{recibidas.length}</Badge>
            </TabsTrigger>
          </TabsList>
          <div className="flex gap-2">
            {activeTab === "recibidas" && (
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="w-4 h-4 mr-1" /> Nueva Factura
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Registrar Factura de Proveedor</DialogTitle>
                    <DialogDescription>
                      Introduce los datos de la factura recibida para registrarla en el libro de IVA soportado.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Fecha factura</Label>
                        <Input
                          type="date"
                          value={nuevaFactura.fecha_expedicion}
                          onChange={(e) => handleNuevaFacturaChange('fecha_expedicion', e.target.value)}
                        />
                      </div>
                      <div>
                        <Label>Fecha recepción</Label>
                        <Input
                          type="date"
                          value={nuevaFactura.fecha_recepcion}
                          onChange={(e) => handleNuevaFacturaChange('fecha_recepcion', e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Número de factura *</Label>
                      <Input
                        placeholder="Ej: FAC-2024-001"
                        value={nuevaFactura.numero_factura}
                        onChange={(e) => handleNuevaFacturaChange('numero_factura', e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>NIF Proveedor *</Label>
                        <Input
                          placeholder="B12345678"
                          value={nuevaFactura.nif_proveedor}
                          onChange={(e) => handleNuevaFacturaChange('nif_proveedor', e.target.value)}
                        />
                      </div>
                      <div>
                        <Label>Nombre Proveedor *</Label>
                        <Input
                          placeholder="Empresa S.L."
                          value={nuevaFactura.nombre_proveedor}
                          onChange={(e) => handleNuevaFacturaChange('nombre_proveedor', e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label>Base Imponible</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={nuevaFactura.base_imponible}
                          onChange={(e) => handleNuevaFacturaChange('base_imponible', parseFloat(e.target.value) || 0)}
                        />
                      </div>
                      <div>
                        <Label>Tipo IVA (%)</Label>
                        <Select 
                          value={nuevaFactura.tipo_iva.toString()} 
                          onValueChange={(v) => handleNuevaFacturaChange('tipo_iva', parseFloat(v))}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="21">21%</SelectItem>
                            <SelectItem value="10">10%</SelectItem>
                            <SelectItem value="4">4%</SelectItem>
                            <SelectItem value="0">0% (Exento)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Total</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={nuevaFactura.total_factura.toFixed(2)}
                          readOnly
                          className="bg-muted"
                        />
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button onClick={handleGuardarFactura} disabled={guardando}>
                      {guardando ? <RefreshCw className="w-4 h-4 animate-spin mr-1" /> : null}
                      Guardar
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
            <Button variant="outline" size="sm">
              <Download className="w-4 h-4 mr-1" /> Exportar
            </Button>
          </div>
        </div>

        <TabsContent value="emitidas" className="mt-4">
          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : emitidas.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No hay facturas emitidas en este período</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Nº Factura</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="text-right">Base 21%</TableHead>
                      <TableHead className="text-right">IVA 21%</TableHead>
                      <TableHead className="text-right">Base 10%</TableHead>
                      <TableHead className="text-right">IVA 10%</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {emitidas.map((factura) => (
                      <TableRow key={factura.id}>
                        <TableCell>{formatDate(factura.fecha_expedicion)}</TableCell>
                        <TableCell className="font-medium">{factura.numero_factura}</TableCell>
                        <TableCell>
                          <div>
                            <p className="text-sm">{factura.nombre_destinatario || 'Sin nombre'}</p>
                            <p className="text-xs text-muted-foreground">{factura.nif_destinatario}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.base_imponible_21)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.cuota_iva_21)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.base_imponible_10)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.cuota_iva_10)}</TableCell>
                        <TableCell className="text-right font-medium">{formatCurrency(factura.total_factura)}</TableCell>
                      </TableRow>
                    ))}
                    {/* Fila de totales */}
                    <TableRow className="bg-muted/50 font-medium">
                      <TableCell colSpan={3}>TOTALES</TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(emitidas.reduce((sum, f) => sum + (f.base_imponible_21 || 0), 0))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(emitidas.reduce((sum, f) => sum + (f.cuota_iva_21 || 0), 0))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(emitidas.reduce((sum, f) => sum + (f.base_imponible_10 || 0), 0))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(emitidas.reduce((sum, f) => sum + (f.cuota_iva_10 || 0), 0))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(emitidas.reduce((sum, f) => sum + (f.total_factura || 0), 0))}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recibidas" className="mt-4">
          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : recibidas.length === 0 ? (
                <div className="text-center py-8">
                  <Receipt className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No hay facturas recibidas en este período</p>
                  <Button 
                    variant="link" 
                    className="mt-2"
                    onClick={() => setDialogOpen(true)}
                  >
                    <Plus className="w-4 h-4 mr-1" /> Registrar primera factura
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Nº Factura</TableHead>
                      <TableHead>Proveedor</TableHead>
                      <TableHead className="text-right">Base</TableHead>
                      <TableHead className="text-right">% IVA</TableHead>
                      <TableHead className="text-right">IVA Soportado</TableHead>
                      <TableHead className="text-right">Deducible</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recibidas.map((factura) => (
                      <TableRow key={factura.id}>
                        <TableCell>{formatDate(factura.fecha_expedicion)}</TableCell>
                        <TableCell className="font-medium">{factura.numero_factura}</TableCell>
                        <TableCell>
                          <div>
                            <p className="text-sm">{factura.nombre_proveedor}</p>
                            <p className="text-xs text-muted-foreground">{factura.nif_proveedor}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.base_imponible)}</TableCell>
                        <TableCell className="text-right">{factura.tipo_iva}%</TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.cuota_iva_soportado)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(factura.cuota_deducible)}</TableCell>
                        <TableCell className="text-right font-medium">{formatCurrency(factura.total_factura)}</TableCell>
                      </TableRow>
                    ))}
                    {/* Fila de totales */}
                    <TableRow className="bg-muted/50 font-medium">
                      <TableCell colSpan={3}>TOTALES</TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(recibidas.reduce((sum, f) => sum + (f.base_imponible || 0), 0))}
                      </TableCell>
                      <TableCell></TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(recibidas.reduce((sum, f) => sum + (f.cuota_iva_soportado || 0), 0))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(recibidas.reduce((sum, f) => sum + (f.cuota_deducible || 0), 0))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(recibidas.reduce((sum, f) => sum + (f.total_factura || 0), 0))}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

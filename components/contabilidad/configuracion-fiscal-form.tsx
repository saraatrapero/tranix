"use client"
import { avisar } from "@/lib/avisos"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { 
  Building2, 
  Save, 
  QrCode, 
  Shield,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Info
} from "lucide-react"
import { guardarConfiguracionFiscal, ConfiguracionFiscal } from "@/app/actions/contabilidad-actions"
import { getConfiguracionEmpresa, ConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import Link from "next/link"

interface ConfiguracionFiscalFormProps {
  configuracion: ConfiguracionFiscal | null
  onSave: () => void
}

export function ConfiguracionFiscalForm({ configuracion, onSave }: ConfiguracionFiscalFormProps) {
  const [guardando, setGuardando] = useState(false)
  const [configEmpresa, setConfigEmpresa] = useState<ConfiguracionEmpresa | null>(null)
  const [cargando, setCargando] = useState(true)
  
  const [formData, setFormData] = useState<Partial<ConfiguracionFiscal>>({
    verifactu_activo: configuracion?.verifactu_activo || false,
    verifactu_modo: configuracion?.verifactu_modo || "test",
    serie_facturas_defecto: configuracion?.serie_facturas_defecto || "F",
    tipo_iva_general: configuracion?.tipo_iva_general || 21,
    tipo_iva_reducido: configuracion?.tipo_iva_reducido || 10,
    tipo_iva_superreducido: configuracion?.tipo_iva_superreducido || 4,
    retencion_irpf_defecto: configuracion?.retencion_irpf_defecto || 15,
  })

  useEffect(() => {
    cargarConfigEmpresa()
  }, [])

  const cargarConfigEmpresa = async () => {
    setCargando(true)
    const result = await getConfiguracionEmpresa()
    if (result.success && result.data) {
      setConfigEmpresa(result.data)
    }
    setCargando(false)
  }

  const handleChange = (field: keyof ConfiguracionFiscal, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!configEmpresa?.nif || !configEmpresa?.nombre_empresa) {
      avisar("Por favor, configure primero los datos de la empresa en Configuración → Empresa")
      return
    }

    setGuardando(true)
    
    // Combinar datos de empresa con configuración fiscal
    const datosCompletos: Partial<ConfiguracionFiscal> = {
      ...formData,
      nif_empresa: configEmpresa.nif || "",
      razon_social: configEmpresa.nombre_empresa,
      direccion_fiscal: configEmpresa.direccion || "",
      email_fiscal: configEmpresa.email || "",
      telefono: configEmpresa.telefono || "",
    }
    
    const result = await guardarConfiguracionFiscal(datosCompletos)
    
    if (result.success) {
      avisar("Configuración guardada correctamente")
      onSave()
    } else {
      avisar("Error: " + result.error)
    }
    setGuardando(false)
  }

  if (cargando) {
    return (
      <div className="flex items-center justify-center p-8">
        <RefreshCw className="w-6 h-6 animate-spin mr-2" />
        <span>Cargando configuración...</span>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Datos de la empresa - Solo lectura desde Configuración */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Datos de la Empresa
          </CardTitle>
          <CardDescription>
            Información obtenida de la configuración general
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {configEmpresa ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">NIF/CIF</Label>
                  <div className="p-2 bg-muted rounded-md font-medium">
                    {configEmpresa.nif || <span className="text-red-500">No configurado</span>}
                  </div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Razón Social</Label>
                  <div className="p-2 bg-muted rounded-md font-medium">
                    {configEmpresa.nombre_empresa}
                  </div>
                </div>
              </div>

              <div>
                <Label className="text-muted-foreground">Dirección</Label>
                <div className="p-2 bg-muted rounded-md">
                  {configEmpresa.direccion || <span className="text-muted-foreground italic">No especificada</span>}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Email</Label>
                  <div className="p-2 bg-muted rounded-md">
                    {configEmpresa.email || <span className="text-muted-foreground italic">No especificado</span>}
                  </div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Teléfono</Label>
                  <div className="p-2 bg-muted rounded-md">
                    {configEmpresa.telefono || <span className="text-muted-foreground italic">No especificado</span>}
                  </div>
                </div>
              </div>

              {(!configEmpresa.nif || !configEmpresa.direccion) && (
                <Alert>
                  <Info className="w-4 h-4" />
                  <AlertDescription className="flex items-center justify-between">
                    <span>Faltan datos fiscales obligatorios para Verifactu</span>
                    <Link href="/configuracion">
                      <Button variant="outline" size="sm" className="ml-2">
                        <ExternalLink className="w-4 h-4 mr-1" />
                        Ir a Configuración
                      </Button>
                    </Link>
                  </AlertDescription>
                </Alert>
              )}
            </>
          ) : (
            <Alert variant="destructive">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription className="flex items-center justify-between">
                <span>No se ha configurado la información de la empresa</span>
                <Link href="/configuracion">
                  <Button variant="outline" size="sm" className="ml-2">
                    <ExternalLink className="w-4 h-4 mr-1" />
                    Configurar Empresa
                  </Button>
                </Link>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Configuración Verifactu */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrCode className="w-5 h-5" />
            Configuración Verifactu
          </CardTitle>
          <CardDescription>
            Sistema de facturación electrónica obligatorio desde 2026
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 border rounded-lg">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-full ${formData.verifactu_activo ? 'bg-green-100' : 'bg-gray-100'}`}>
                {formData.verifactu_activo ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-gray-400" />
                )}
              </div>
              <div>
                <p className="font-medium">Verifactu Activo</p>
                <p className="text-sm text-muted-foreground">
                  Las facturas incluirán código QR y hash de verificación
                </p>
              </div>
            </div>
            <Switch
              checked={formData.verifactu_activo}
              onCheckedChange={(checked) => handleChange("verifactu_activo", checked)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="verifactu_modo">Modo de operación</Label>
              <Select 
                value={formData.verifactu_modo} 
                onValueChange={(v) => handleChange("verifactu_modo", v as 'test' | 'produccion')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="test">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="bg-yellow-50">Test</Badge>
                      Modo de pruebas
                    </div>
                  </SelectItem>
                  <SelectItem value="produccion">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-green-100 text-green-700">Producción</Badge>
                      Envío real a AEAT
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                En modo test, las facturas no se envían realmente a la AEAT
              </p>
            </div>
            <div>
              <Label htmlFor="serie_facturas">Serie de facturas</Label>
              <Input
                id="serie_facturas"
                placeholder="F"
                value={formData.serie_facturas_defecto}
                onChange={(e) => handleChange("serie_facturas_defecto", e.target.value.toUpperCase())}
                maxLength={10}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Prefijo para la numeración de facturas
              </p>
            </div>
          </div>

          {formData.verifactu_activo && formData.verifactu_modo === 'produccion' && (
            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-yellow-600 mt-0.5" />
                <div>
                  <p className="font-medium text-yellow-800">Certificado Digital Requerido</p>
                  <p className="text-sm text-yellow-700 mt-1">
                    Para el envío en producción a la AEAT es necesario configurar un certificado 
                    digital válido. Contacte con soporte técnico para su configuración.
                  </p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Configuración IVA */}
      <Card>
        <CardHeader>
          <CardTitle>Tipos de IVA</CardTitle>
          <CardDescription>
            Configuración de los tipos impositivos aplicables
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="iva_general">IVA General (%)</Label>
              <Input
                id="iva_general"
                type="number"
                step="0.01"
                value={formData.tipo_iva_general}
                onChange={(e) => handleChange("tipo_iva_general", parseFloat(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="iva_reducido">IVA Reducido (%)</Label>
              <Input
                id="iva_reducido"
                type="number"
                step="0.01"
                value={formData.tipo_iva_reducido}
                onChange={(e) => handleChange("tipo_iva_reducido", parseFloat(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="iva_superreducido">IVA Superreducido (%)</Label>
              <Input
                id="iva_superreducido"
                type="number"
                step="0.01"
                value={formData.tipo_iva_superreducido}
                onChange={(e) => handleChange("tipo_iva_superreducido", parseFloat(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="retencion_irpf">Retención IRPF (%)</Label>
              <Input
                id="retencion_irpf"
                type="number"
                step="0.01"
                value={formData.retencion_irpf_defecto}
                onChange={(e) => handleChange("retencion_irpf_defecto", parseFloat(e.target.value))}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Botón guardar */}
      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={guardando}>
          {guardando ? (
            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-2" />
          )}
          Guardar Configuración
        </Button>
      </div>
    </form>
  )
}

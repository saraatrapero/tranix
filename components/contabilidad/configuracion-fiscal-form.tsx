"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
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
  RefreshCw
} from "lucide-react"
import { guardarConfiguracionFiscal, ConfiguracionFiscal } from "@/app/actions/contabilidad-actions"

interface ConfiguracionFiscalFormProps {
  configuracion: ConfiguracionFiscal | null
  onSave: () => void
}

export function ConfiguracionFiscalForm({ configuracion, onSave }: ConfiguracionFiscalFormProps) {
  const [guardando, setGuardando] = useState(false)
  const [formData, setFormData] = useState<Partial<ConfiguracionFiscal>>({
    nif_empresa: configuracion?.nif_empresa || "",
    razon_social: configuracion?.razon_social || "",
    nombre_comercial: configuracion?.nombre_comercial || "",
    direccion_fiscal: configuracion?.direccion_fiscal || "",
    codigo_postal: configuracion?.codigo_postal || "",
    ciudad: configuracion?.ciudad || "",
    provincia: configuracion?.provincia || "",
    pais: configuracion?.pais || "ES",
    email_fiscal: configuracion?.email_fiscal || "",
    telefono: configuracion?.telefono || "",
    verifactu_activo: configuracion?.verifactu_activo || false,
    verifactu_modo: configuracion?.verifactu_modo || "test",
    serie_facturas_defecto: configuracion?.serie_facturas_defecto || "F",
    tipo_iva_general: configuracion?.tipo_iva_general || 21,
    tipo_iva_reducido: configuracion?.tipo_iva_reducido || 10,
    tipo_iva_superreducido: configuracion?.tipo_iva_superreducido || 4,
    retencion_irpf_defecto: configuracion?.retencion_irpf_defecto || 15,
  })

  const handleChange = (field: keyof ConfiguracionFiscal, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.nif_empresa || !formData.razon_social || !formData.direccion_fiscal) {
      alert("Por favor, complete los campos obligatorios: NIF, Razón Social y Dirección Fiscal")
      return
    }

    setGuardando(true)
    const result = await guardarConfiguracionFiscal(formData)
    
    if (result.success) {
      alert("Configuración guardada correctamente")
      onSave()
    } else {
      alert("Error: " + result.error)
    }
    setGuardando(false)
  }

  const provincias = [
    "Álava", "Albacete", "Alicante", "Almería", "Asturias", "Ávila", "Badajoz", "Barcelona",
    "Burgos", "Cáceres", "Cádiz", "Cantabria", "Castellón", "Ciudad Real", "Córdoba", "Cuenca",
    "Gerona", "Granada", "Guadalajara", "Guipúzcoa", "Huelva", "Huesca", "Islas Baleares",
    "Jaén", "La Coruña", "La Rioja", "Las Palmas", "León", "Lérida", "Lugo", "Madrid",
    "Málaga", "Murcia", "Navarra", "Orense", "Palencia", "Pontevedra", "Salamanca",
    "Santa Cruz de Tenerife", "Segovia", "Sevilla", "Soria", "Tarragona", "Teruel", "Toledo",
    "Valencia", "Valladolid", "Vizcaya", "Zamora", "Zaragoza", "Ceuta", "Melilla"
  ]

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Datos de la empresa */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Datos de la Empresa
          </CardTitle>
          <CardDescription>
            Información fiscal obligatoria para la emisión de facturas
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="nif_empresa">NIF/CIF *</Label>
              <Input
                id="nif_empresa"
                placeholder="B12345678"
                value={formData.nif_empresa}
                onChange={(e) => handleChange("nif_empresa", e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="razon_social">Razón Social *</Label>
              <Input
                id="razon_social"
                placeholder="Mi Empresa S.L."
                value={formData.razon_social}
                onChange={(e) => handleChange("razon_social", e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="nombre_comercial">Nombre Comercial</Label>
            <Input
              id="nombre_comercial"
              placeholder="Nombre comercial (opcional)"
              value={formData.nombre_comercial || ""}
              onChange={(e) => handleChange("nombre_comercial", e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="direccion_fiscal">Dirección Fiscal *</Label>
            <Input
              id="direccion_fiscal"
              placeholder="Calle Principal, 123"
              value={formData.direccion_fiscal}
              onChange={(e) => handleChange("direccion_fiscal", e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="codigo_postal">Código Postal *</Label>
              <Input
                id="codigo_postal"
                placeholder="28001"
                value={formData.codigo_postal}
                onChange={(e) => handleChange("codigo_postal", e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ciudad">Ciudad *</Label>
              <Input
                id="ciudad"
                placeholder="Madrid"
                value={formData.ciudad}
                onChange={(e) => handleChange("ciudad", e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="provincia">Provincia *</Label>
              <Select 
                value={formData.provincia} 
                onValueChange={(v) => handleChange("provincia", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {provincias.map(p => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="pais">País</Label>
              <Input
                id="pais"
                value={formData.pais || "ES"}
                onChange={(e) => handleChange("pais", e.target.value)}
                disabled
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="email_fiscal">Email fiscal</Label>
              <Input
                id="email_fiscal"
                type="email"
                placeholder="facturacion@miempresa.com"
                value={formData.email_fiscal || ""}
                onChange={(e) => handleChange("email_fiscal", e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="telefono">Teléfono</Label>
              <Input
                id="telefono"
                placeholder="912345678"
                value={formData.telefono || ""}
                onChange={(e) => handleChange("telefono", e.target.value)}
              />
            </div>
          </div>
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

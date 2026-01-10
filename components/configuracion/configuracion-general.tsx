"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getConfiguracionEmpresa, updateConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import { useState, useEffect, useRef } from "react"
import { Upload, X, Building2 } from "lucide-react"
import { toast } from "sonner"
import Image from "next/image"

export function ConfiguracionGeneral() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [config, setConfig] = useState({
    nombre_empresa: "",
    logo_url: "",
    nif: "",
    direccion: "",
    telefono: "",
    email: "",
    web: "",
  })
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadConfig()
  }, [])

  async function loadConfig() {
    try {
      const result = await getConfiguracionEmpresa()
      if (result.success && result.data) {
        setConfig({
          nombre_empresa: result.data.nombre_empresa || "",
          logo_url: result.data.logo_url || "",
          nif: result.data.nif || "",
          direccion: result.data.direccion || "",
          telefono: result.data.telefono || "",
          email: result.data.email || "",
          web: result.data.web || "",
        })
        if (result.data.logo_url) {
          setLogoPreview(result.data.logo_url)
        }
      }
    } catch (error) {
      console.error("Error al cargar configuración:", error)
      toast.error("Error al cargar la configuración")
    } finally {
      setLoading(false)
    }
  }

  function handleInputChange(field: string, value: string) {
    setConfig((prev) => ({ ...prev, [field]: value }))
  }

  function handleLogoClick() {
    fileInputRef.current?.click()
  }

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    // Validar tipo de archivo
    if (!file.type.startsWith("image/")) {
      toast.error("Por favor selecciona una imagen válida")
      return
    }

    // Validar tamaño (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error("La imagen no debe superar los 2MB")
      return
    }

    // Convertir a base64 para preview y almacenamiento
    const reader = new FileReader()
    reader.onloadend = () => {
      const base64 = reader.result as string
      setLogoPreview(base64)
      setConfig((prev) => ({ ...prev, logo_url: base64 }))
    }
    reader.readAsDataURL(file)
  }

  function handleRemoveLogo() {
    setLogoPreview(null)
    setConfig((prev) => ({ ...prev, logo_url: "" }))
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  async function handleSave() {
    setSaving(true)
    try {
      const result = await updateConfiguracionEmpresa(config)
      if (result.success) {
        toast.success("Configuración guardada correctamente")
        // Recargar para obtener datos actualizados
        await loadConfig()
      } else {
        toast.error(result.error || "Error al guardar la configuración")
      }
    } catch (error) {
      console.error("Error al guardar:", error)
      toast.error("Error al guardar la configuración")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Información de la Empresa</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Logo de la empresa */}
          <div className="space-y-2">
            <Label>Logo de la Empresa</Label>
            <div className="flex items-start gap-4">
              <div className="relative">
                {logoPreview ? (
                  <div className="relative w-40 h-40 border-2 border-dashed border-gray-300 rounded-lg overflow-hidden bg-white">
                    <Image
                      src={logoPreview}
                      alt="Logo de la empresa"
                      fill
                      className="object-contain p-2"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogoClick}
                    className="w-40 h-40 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center gap-2 hover:border-blue-600 hover:bg-gray-50 transition-colors"
                  >
                    <Building2 className="h-12 w-12 text-gray-400" />
                    <span className="text-sm text-gray-500">Subir logo</span>
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
              </div>
              <div className="flex-1 text-sm text-gray-600">
                <p className="mb-2">El logo aparecerá en:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Cabecera del dashboard</li>
                  <li>PDFs de albaranes y facturas</li>
                  <li>Documentos oficiales</li>
                </ul>
                <p className="mt-2 text-xs text-gray-500">
                  Formatos: JPG, PNG, SVG • Tamaño máximo: 2MB
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="nombre-empresa">Nombre de la Empresa</Label>
              <Input
                id="nombre-empresa"
                placeholder="RentPro"
                value={config.nombre_empresa}
                onChange={(e) => handleInputChange("nombre_empresa", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nif">CIF/NIF</Label>
              <Input
                id="nif"
                placeholder="B12345678"
                value={config.nif}
                onChange={(e) => handleInputChange("nif", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="direccion">Dirección</Label>
            <Input
              id="direccion"
              placeholder="Calle Principal 123, 28001 Madrid"
              value={config.direccion}
              onChange={(e) => handleInputChange("direccion", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="telefono">Teléfono</Label>
              <Input
                id="telefono"
                placeholder="+34 912 345 678"
                value={config.telefono}
                onChange={(e) => handleInputChange("telefono", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="info@empresa.com"
                value={config.email}
                onChange={(e) => handleInputChange("email", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="web">Sitio Web</Label>
            <Input
              id="web"
              placeholder="https://www.empresa.com"
              value={config.web}
              onChange={(e) => handleInputChange("web", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
              Guardando...
            </>
          ) : (
            "Guardar Configuración"
          )}
        </Button>
      </div>
    </div>
  )
}

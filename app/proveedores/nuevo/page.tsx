"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import type React from "react"

import { useState } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { createProveedor } from "@/app/actions/proveedores-actions"
import { DireccionSearch } from "@/components/ui/direccion-search"

export default function NuevoProveedorPage() {
  const router = useRouter()
  const volver = useVolver("/proveedores")
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    nombre: "",
    contacto: "",
    telefono: "",
    email: "",
    cif: "",
    notas: "",
  })
  
  const [direccionData, setDireccionData] = useState({
    calle: "",
    numero: "",
    codigoPostal: "",
    ciudad: "",
    provincia: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    logger.log("[v0] Enviando datos del proveedor:", { 
      ...formData, 
      calle: direccionData.calle,
      numero: direccionData.numero,
      codigo_postal: direccionData.codigoPostal,
      ciudad: direccionData.ciudad,
      provincia: direccionData.provincia,
    })
    
    const result = await createProveedor({
      ...formData,
      calle: direccionData.calle,
      numero: direccionData.numero,
      codigo_postal: direccionData.codigoPostal,
      ciudad: direccionData.ciudad,
      provincia: direccionData.provincia,
    })

    logger.log("[v0] Resultado de createProveedor:", result)

    setLoading(false)

    if (result.success) {
      logger.log("[v0] Proveedor creado exitosamente, redirigiendo...")
      volver()
    } else {
      console.error("[v0] Error al crear proveedor:", result.error)
      avisar("Error al crear proveedor: " + result.error)
    }
  }

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Nuevo Proveedor</h1>
              <p className="text-muted-foreground">Registra un nuevo proveedor o suministrador</p>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Información Básica</CardTitle>
                  <CardDescription>Datos principales del proveedor</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="nombre">Nombre del Proveedor *</Label>
                    <Input
                      id="nombre"
                      required
                      value={formData.nombre}
                      onChange={(e) => handleChange("nombre", e.target.value)}
                      placeholder="Ej: Muebles García S.L."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contacto">Persona de Contacto</Label>
                    <Input
                      id="contacto"
                      value={formData.contacto}
                      onChange={(e) => handleChange("contacto", e.target.value)}
                      placeholder="Ej: Juan García"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="telefono">Teléfono</Label>
                      <Input
                        id="telefono"
                        value={formData.telefono}
                        onChange={(e) => handleChange("telefono", e.target.value)}
                        placeholder="912 345 678"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleChange("email", e.target.value)}
                        placeholder="info@proveedor.com"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="cif">CIF / NIF</Label>
                    <Input
                      id="cif"
                      value={formData.cif}
                      onChange={(e) => handleChange("cif", e.target.value)}
                      placeholder="B12345678"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Dirección</CardTitle>
                  <CardDescription>Datos de ubicación del proveedor</CardDescription>
                </CardHeader>
                <CardContent>
                  <DireccionSearch
                    value={direccionData}
                    onChange={setDireccionData}
                  />
                </CardContent>
              </Card>
            </div>

            <Card className="mt-6">
              <CardHeader>
                <CardTitle>Notas</CardTitle>
                <CardDescription>Información adicional</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea
                  id="notas"
                  value={formData.notas}
                  onChange={(e) => handleChange("notas", e.target.value)}
                  placeholder="Información adicional sobre el proveedor..."
                  rows={4}
                />
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4 mt-6">
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Guardando..." : "Guardar Proveedor"}
              </Button>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

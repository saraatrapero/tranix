"use client"

import type React from "react"

import { useState } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import { createCliente } from "@/app/actions/clientes-actions"
import { DireccionAutocomplete } from "@/components/ui/direccion-autocomplete"

export default function NuevoClientePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    nombre: "",
    apellidos: "",
    email: "",
    telefono: "",
    empresa: "",
    nif: "",
    tipo_cliente: "particular",
    calle: "",
    codigo_postal: "",
    ciudad: "",
    provincia: "",
    pais: "España",
    notas: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    console.log("[v0] Submitting cliente form with data:", formData)

    const result = await createCliente({
      nombre: formData.nombre,
      apellidos: formData.apellidos,
      email: formData.email,
      telefono: formData.telefono,
      empresa: formData.empresa || undefined,
      nif: formData.nif || undefined,
      calle: formData.calle || undefined,
      codigo_postal: formData.codigo_postal || undefined,
      ciudad: formData.ciudad || undefined,
      pais: formData.pais || undefined,
    })

    setLoading(false)

    if (result.success) {
      console.log("[v0] Cliente created, redirecting to /clientes")
      router.refresh()
      router.push("/clientes")
    } else {
      console.error("[v0] Error creating cliente:", result.error)
      alert("Error al crear cliente: " + result.error)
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
              <h1 className="text-3xl font-bold tracking-tight">Nuevo Cliente</h1>
              <p className="text-muted-foreground">Completa todos los datos para poder facturar</p>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Datos Personales */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Datos Personales</CardTitle>
                  <CardDescription>Información básica del cliente</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="nombre">Nombre *</Label>
                      <Input
                        id="nombre"
                        required
                        value={formData.nombre}
                        onChange={(e) => handleChange("nombre", e.target.value)}
                        placeholder="Juan"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="apellidos">Apellidos</Label>
                      <Input
                        id="apellidos"
                        value={formData.apellidos}
                        onChange={(e) => handleChange("apellidos", e.target.value)}
                        placeholder="García Pérez"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="email">Email *</Label>
                      <Input
                        id="email"
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => handleChange("email", e.target.value)}
                        placeholder="juan@example.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="telefono">Teléfono *</Label>
                      <Input
                        id="telefono"
                        required
                        value={formData.telefono}
                        onChange={(e) => handleChange("telefono", e.target.value)}
                        placeholder="666 123 456"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Datos Fiscales */}
              <Card>
                <CardHeader>
                  <CardTitle>Datos Fiscales</CardTitle>
                  <CardDescription>Para facturación</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="tipo_cliente">Tipo de Cliente</Label>
                    <Select
                      value={formData.tipo_cliente}
                      onValueChange={(value) => handleChange("tipo_cliente", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="particular">Particular</SelectItem>
                        <SelectItem value="empresa">Empresa</SelectItem>
                        <SelectItem value="autonomo">Autónomo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {formData.tipo_cliente !== "particular" && (
                    <div className="space-y-2">
                      <Label htmlFor="empresa">Nombre Empresa</Label>
                      <Input
                        id="empresa"
                        value={formData.empresa}
                        onChange={(e) => handleChange("empresa", e.target.value)}
                        placeholder="Eventos García S.L."
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="nif">NIF/CIF</Label>
                    <Input
                      id="nif"
                      value={formData.nif}
                      onChange={(e) => handleChange("nif", e.target.value)}
                      placeholder="12345678A"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Dirección */}
              <Card className="lg:col-span-3">
                <CardHeader>
                  <CardTitle>Dirección de Facturación</CardTitle>
                  <CardDescription>Dirección completa para facturas</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Dirección autocompletada */}
                  <div className="space-y-2">
                    <Label>Dirección completa</Label>
                    <DireccionAutocomplete
                      value={formData.calle}
                      onChange={(val) => setFormData({ ...formData, calle: val })}
                      onSelect={(data) => setFormData({
                        ...formData,
                        calle: data.calle,
                        ciudad: data.ciudad,
                        codigo_postal: data.codigo_postal,
                        pais: data.pais,
                      })}
                      placeholder="Buscar dirección..."
                    />
                  </div>

                  {/* Campos autocompletados visibles */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="calle">Calle</Label>
                      <Input
                        id="calle"
                        placeholder="Calle"
                        value={formData.calle || ""}
                        onChange={(e) => setFormData({ ...formData, calle: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="codigo_postal">Código Postal</Label>
                      <Input
                        id="codigo_postal"
                        placeholder="CP"
                        value={formData.codigo_postal || ""}
                        onChange={(e) => setFormData({ ...formData, codigo_postal: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="ciudad">Ciudad</Label>
                      <Input
                        id="ciudad"
                        placeholder="Ciudad"
                        value={formData.ciudad || ""}
                        onChange={(e) => setFormData({ ...formData, ciudad: e.target.value })}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex justify-end gap-4 mt-6">
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Guardando..." : "Guardar Cliente"}
              </Button>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

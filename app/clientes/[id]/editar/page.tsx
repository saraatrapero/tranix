"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import { getClienteById, updateCliente } from "@/app/actions/clientes-actions"
import { DireccionSearch } from "@/components/ui/direccion-search"

export default function EditarClientePage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [loadingData, setLoadingData] = useState(true)
  const [formData, setFormData] = useState({
    nombre: "",
    apellidos: "",
    email: "",
    telefono: "",
    empresa: "",
    nif: "",
    tipo_cliente: "particular",
    notas: "",
  })
  
  const [direccionData, setDireccionData] = useState({
    calle: "",
    numero: "",
    codigoPostal: "",
    ciudad: "",
    provincia: "",
  })

  useEffect(() => {
    const cargarCliente = async () => {
      setLoadingData(true)
      console.log("[ClienteEditar] Cargando cliente:", params.id)
      const result = await getClienteById(params.id)
      console.log("[ClienteEditar] Resultado:", result)
      if (result.success && result.data) {
        const cliente = result.data
        console.log("[ClienteEditar] Cliente cargado:", cliente)
        setFormData({
          nombre: cliente.nombre || "",
          apellidos: cliente.apellidos || "",
          email: cliente.email || "",
          telefono: cliente.telefono || "",
          empresa: cliente.empresa || "",
          nif: cliente.nif || "",
          tipo_cliente: cliente.tipo_cliente || "particular",
          notas: cliente.notas || "",
        })
        setDireccionData({
          calle: cliente.calle || "",
          numero: cliente.numero || "",
          codigoPostal: cliente.codigo_postal || "",
          ciudad: cliente.ciudad || "",
          provincia: cliente.provincia || "",
        })
      } else {
        console.error("[ClienteEditar] Error o sin datos:", result.error)
        alert("Error al cargar cliente: " + (result.error || "desconocido"))
      }
      setLoadingData(false)
    }
    cargarCliente()
  }, [params.id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    console.log("[Cliente] Actualizando cliente con data:", formData)

    const result = await updateCliente(params.id, {
      nombre: formData.nombre,
      apellidos: formData.apellidos,
      email: formData.email,
      telefono: formData.telefono,
      empresa: formData.empresa || undefined,
      nif: formData.nif || undefined,
      tipo_cliente: formData.tipo_cliente,
      calle: direccionData.calle || undefined,
      numero: direccionData.numero || undefined,
      codigo_postal: direccionData.codigoPostal || undefined,
      ciudad: direccionData.ciudad || undefined,
      provincia: direccionData.provincia || undefined,
      notas: formData.notas || undefined,
    })

    setLoading(false)

    if (result.success) {
      alert("✅ Cliente actualizado exitosamente")
      router.push(`/clientes/${params.id}`)
    } else {
      alert(`❌ Error al actualizar cliente: ${result.error}`)
    }
  }

  if (loadingData) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando datos del cliente...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.push(`/clientes/${params.id}`)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Editar Cliente</h1>
              <p className="text-muted-foreground">Actualiza la información del cliente</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Información Personal</CardTitle>
                <CardDescription>Datos básicos del cliente</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="nombre">
                      Nombre <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="nombre"
                      placeholder="Nombre del cliente"
                      value={formData.nombre}
                      onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="apellidos">Apellidos</Label>
                    <Input
                      id="apellidos"
                      placeholder="Apellidos"
                      value={formData.apellidos}
                      onChange={(e) => setFormData({ ...formData, apellidos: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">
                      Email <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="correo@ejemplo.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="telefono">
                      Teléfono <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="telefono"
                      placeholder="+34 600 000 000"
                      value={formData.telefono}
                      onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="empresa">Empresa</Label>
                    <Input
                      id="empresa"
                      placeholder="Nombre de la empresa (opcional)"
                      value={formData.empresa}
                      onChange={(e) => setFormData({ ...formData, empresa: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nif">NIF / CIF</Label>
                    <Input
                      id="nif"
                      placeholder="12345678A"
                      value={formData.nif}
                      onChange={(e) => setFormData({ ...formData, nif: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="tipo_cliente">Tipo de Cliente</Label>
                  <Select
                    value={formData.tipo_cliente}
                    onValueChange={(value) => setFormData({ ...formData, tipo_cliente: value })}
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
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Dirección</CardTitle>
                <CardDescription>Ubicación del cliente para entregas</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <DireccionSearch
                  value={direccionData.calle}
                  onAddressSelect={(address) => {
                    setDireccionData({
                      calle: address.calle || "",
                      numero: address.numero || "",
                      codigoPostal: address.codigoPostal || "",
                      ciudad: address.ciudad || "",
                      provincia: address.provincia || "",
                    })
                  }}
                  onManualChange={(value) => setDireccionData({ ...direccionData, calle: value })}
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="numero">Número</Label>
                    <Input
                      id="numero"
                      placeholder="Nº"
                      value={direccionData.numero}
                      onChange={(e) => setDireccionData({ ...direccionData, numero: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="codigoPostal">Código Postal</Label>
                    <Input
                      id="codigoPostal"
                      placeholder="28001"
                      value={direccionData.codigoPostal}
                      onChange={(e) => setDireccionData({ ...direccionData, codigoPostal: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ciudad">Ciudad</Label>
                    <Input
                      id="ciudad"
                      placeholder="Madrid"
                      value={direccionData.ciudad}
                      onChange={(e) => setDireccionData({ ...direccionData, ciudad: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="provincia">Provincia</Label>
                  <Input
                    id="provincia"
                    placeholder="Madrid"
                    value={direccionData.provincia}
                    onChange={(e) => setDireccionData({ ...direccionData, provincia: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Notas</CardTitle>
                <CardDescription>Información adicional sobre el cliente</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder="Notas, preferencias o información relevante..."
                  value={formData.notas}
                  onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                  rows={4}
                />
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
              <Button type="button" variant="outline" onClick={() => router.push(`/clientes/${params.id}`)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Actualizando..." : "Actualizar Cliente"}
              </Button>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

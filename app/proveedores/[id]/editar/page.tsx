"use client"

import type React from "react"

import { useState, useEffect, use } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import { getProveedorById, updateProveedor } from "@/app/actions/proveedores-actions"
import { DireccionSearch } from "@/components/ui/direccion-search"
import { useToast } from "@/hooks/use-toast"

export default function EditarProveedorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [loadingData, setLoadingData] = useState(true)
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

  useEffect(() => {
    const cargarProveedor = async () => {
      setLoadingData(true)
      console.log("[ProveedorEditar] Cargando proveedor:", id)
      const result = await getProveedorById(id)
      console.log("[ProveedorEditar] Resultado:", result)
      if (result.success && result.data) {
        const proveedor = result.data
        console.log("[ProveedorEditar] Proveedor cargado:", proveedor)
        setFormData({
          nombre: proveedor.nombre || "",
          contacto: proveedor.contacto || "",
          telefono: proveedor.telefono || "",
          email: proveedor.email || "",
          cif: proveedor.cif || "",
          notas: proveedor.notas || "",
        })
        
        // Cargar campos de dirección: prioriza campos individuales, si no hay parsea direccion concatenada
        if (proveedor.calle || proveedor.numero || proveedor.codigo_postal || proveedor.ciudad || proveedor.provincia) {
          // Tiene campos individuales (nuevo formato)
          setDireccionData({
            calle: proveedor.calle || "",
            numero: proveedor.numero || "",
            codigoPostal: proveedor.codigo_postal || "",
            ciudad: proveedor.ciudad || "",
            provincia: proveedor.provincia || "",
          })
          console.log("[ProveedorEditar] Dirección cargada (campos individuales):", {
            calle: proveedor.calle,
            numero: proveedor.numero,
            codigo_postal: proveedor.codigo_postal,
            ciudad: proveedor.ciudad,
            provincia: proveedor.provincia,
          })
        } else if (proveedor.direccion) {
          // Solo tiene direccion concatenada (formato antiguo) - parsear
          console.log("[ProveedorEditar] Parseando direccion concatenada:", proveedor.direccion)
          const parts = proveedor.direccion.split(",").map((p: string) => p.trim())
          
          // Intentar extraer componentes del formato: "Calle Nombre 123, 28080 Madrid, Comunidad"
          let calleCompleta = parts[0] || ""
          const codigoPostalCiudad = parts[1] || ""
          const provincia = parts[2] || ""
          
          // Separar calle y número del primer componente
          const calleMatch = calleCompleta.match(/^(.+?)\s+(\d+[A-Za-z]?)$/)
          const calle = calleMatch ? calleMatch[1] : calleCompleta
          const numero = calleMatch ? calleMatch[2] : ""
          
          // Separar código postal y ciudad del segundo componente
          const cpCiudadMatch = codigoPostalCiudad.match(/^(\d{5})\s+(.+)$/)
          const codigoPostal = cpCiudadMatch ? cpCiudadMatch[1] : ""
          const ciudad = cpCiudadMatch ? cpCiudadMatch[2] : codigoPostalCiudad
          
          setDireccionData({
            calle,
            numero,
            codigoPostal,
            ciudad,
            provincia,
          })
          console.log("[ProveedorEditar] Dirección parseada:", { calle, numero, codigoPostal, ciudad, provincia })
        } else {
          // Sin dirección
          setDireccionData({
            calle: "",
            numero: "",
            codigoPostal: "",
            ciudad: "",
            provincia: "",
          })
        }
      } else {
        console.error("[ProveedorEditar] Error o sin datos:", result.error)
        toast({
          title: "Error",
          description: result.error || "No se pudo cargar el proveedor",
          variant: "destructive",
        })
        router.push("/proveedores")
      }
      setLoadingData(false)
    }
    cargarProveedor()
  }, [id, router, toast])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    const result = await updateProveedor(id, {
      ...formData,
      calle: direccionData.calle,
      numero: direccionData.numero,
      codigo_postal: direccionData.codigoPostal,
      ciudad: direccionData.ciudad,
      provincia: direccionData.provincia,
    })

    setLoading(false)

    if (result.success) {
      toast({
        title: "Proveedor actualizado",
        description: "Los cambios se han guardado correctamente",
      })
      router.push(`/proveedores/${id}`)
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo actualizar el proveedor",
        variant: "destructive",
      })
    }
  }

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  if (loadingData) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Cargando datos del proveedor...</p>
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
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Editar Proveedor</h1>
              <p className="text-muted-foreground">Actualiza los datos del proveedor</p>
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
                {loading ? "Guardando..." : "Guardar Cambios"}
              </Button>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

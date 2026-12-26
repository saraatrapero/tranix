"use client"
import { logger } from "@/lib/logger"

import { useState, useEffect, use } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Edit, Trash2, Package, Phone, Mail, MapPin, FileText, Building2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { getProveedorById, deleteProveedor } from "@/app/actions/proveedores-actions"
import { useToast } from "@/hooks/use-toast"
import { FacturasDeProveedor } from "@/components/facturacion/facturas-proveedor-panel"
import { confirmar } from "@/lib/confirmar"

export default function ProveedorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { toast } = useToast()
  const [proveedor, setProveedor] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const cargarProveedor = async () => {
      setLoading(true)
      logger.log("[ProveedorDetail] Cargando proveedor:", id)
      const result = await getProveedorById(id)
      logger.log("[ProveedorDetail] Resultado:", result)
      if (result.success && result.data) {
        setProveedor(result.data)
      } else {
        console.error("[ProveedorDetail] Error o sin datos:", result.error)
        toast({
          title: "Error",
          description: result.error || "No se pudo cargar el proveedor",
          variant: "destructive",
        })
      }
      setLoading(false)
    }
    cargarProveedor()
  }, [id, toast])

  const handleEliminar = async () => {
    if (!await confirmar("¿Estás seguro de que quieres eliminar este proveedor?")) {
      return
    }

    const result = await deleteProveedor(id)
    if (result.success) {
      toast({
        title: "Proveedor eliminado",
        description: "El proveedor se ha eliminado correctamente",
      })
      router.push("/proveedores")
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo eliminar el proveedor",
        variant: "destructive",
      })
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Cargando proveedor...</p>
        </div>
      </div>
    )
  }

  if (!proveedor) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <Package className="h-12 w-12 text-muted-foreground mb-4" />
          <h2 className="text-2xl font-bold mb-2">Proveedor no encontrado</h2>
          <p className="text-muted-foreground mb-4">El proveedor que buscas no existe</p>
          <Button onClick={() => router.push("/proveedores")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Proveedores
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => router.back()}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-3xl font-bold tracking-tight">{proveedor.nombre}</h1>
                  {proveedor.activo && <Badge variant="secondary">Activo</Badge>}
                </div>
                <p className="text-muted-foreground">Detalles del proveedor</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => router.push(`/proveedores/${id}/editar`)}>
                <Edit className="h-4 w-4 mr-2" />
                Editar
              </Button>
              <Button variant="destructive" onClick={handleEliminar}>
                <Trash2 className="h-4 w-4 mr-2" />
                Eliminar
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Información de Contacto</CardTitle>
                <CardDescription>Datos de contacto del proveedor</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {proveedor.contacto && (
                  <div className="flex items-center gap-3">
                    <Package className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Persona de contacto</p>
                      <p className="font-medium">{proveedor.contacto}</p>
                    </div>
                  </div>
                )}
                {proveedor.telefono && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Teléfono</p>
                      <p className="font-medium">{proveedor.telefono}</p>
                    </div>
                  </div>
                )}
                {proveedor.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Email</p>
                      <p className="font-medium">{proveedor.email}</p>
                    </div>
                  </div>
                )}
                {proveedor.cif && (
                  <div className="flex items-center gap-3">
                    <Building2 className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">CIF / NIF</p>
                      <p className="font-medium">{proveedor.cif}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Dirección</CardTitle>
                <CardDescription>Ubicación del proveedor</CardDescription>
              </CardHeader>
              <CardContent>
                {proveedor.direccion ? (
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">Dirección</p>
                      <p className="font-medium">{proveedor.direccion}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No se ha registrado dirección</p>
                )}
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Facturas</CardTitle>
                <CardDescription>Facturas recibidas de este proveedor</CardDescription>
              </CardHeader>
              <CardContent>
                <FacturasDeProveedor proveedorId={String(proveedor.id)} nif={proveedor.cif || undefined} />
              </CardContent>
            </Card>

            {proveedor.notas && (
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>Notas</CardTitle>
                  <CardDescription>Información adicional</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-start gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <p className="text-sm">{proveedor.notas}</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

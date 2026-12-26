"use client"
import { logger } from "@/lib/logger"

import { useState, useEffect } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Search, Package, Plus, Phone, Mail, MoreHorizontal, Eye, Edit, Trash2 } from "lucide-react"
import { getProveedores, deleteProveedor } from "@/app/actions/proveedores-actions"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"
import { ResumenProveedores } from "@/components/resumen/resumen-proveedores"
import { ContabilizarFactura } from "@/components/proveedores/contabilizar-factura"
import { confirmar } from "@/lib/confirmar"

export default function ProveedoresPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [proveedores, setProveedores] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [eliminando, setEliminando] = useState<string | null>(null)

  useEffect(() => {
    cargarProveedores()
  }, [])

  useEffect(() => {
    const handleFocus = () => {
      cargarProveedores()
    }
    window.addEventListener("focus", handleFocus)
    return () => window.removeEventListener("focus", handleFocus)
  }, [])

  const cargarProveedores = async () => {
    setLoading(true)
    const result = await getProveedores()
    if (result.success) {
      logger.log("[v0] Proveedores cargados:", result.data.length)
      setProveedores(result.data)
    }
    setLoading(false)
  }

  const proveedoresFiltrados = proveedores.filter((proveedor) => {
    if (!searchQuery) return true
    const query = searchQuery.toLowerCase()
    return (
      proveedor.nombre?.toLowerCase().includes(query) ||
      proveedor.email?.toLowerCase().includes(query) ||
      proveedor.contacto?.toLowerCase().includes(query)
    )
  })

  const handleVerDetalles = (id: string) => {
    router.push(`/proveedores/${id}`)
  }

  const handleEditar = (id: string) => {
    router.push(`/proveedores/${id}/editar`)
  }

  const handleEliminar = async (id: string) => {
    if (!await confirmar("¿Estás seguro de que quieres eliminar este proveedor?")) {
      return
    }

    setEliminando(id)
    const result = await deleteProveedor(id)
    
    if (result.success) {
      toast({
        title: "Proveedor eliminado",
        description: "El proveedor se ha eliminado correctamente",
      })
      await cargarProveedores()
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo eliminar el proveedor",
        variant: "destructive",
      })
    }
    setEliminando(null)
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Proveedores</h1>
              <p className="text-muted-foreground">Gestión de proveedores y suministradores</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ContabilizarFactura onProveedorCreado={cargarProveedores} />
              <Button onClick={() => router.push("/proveedores/nuevo")}>
                <Plus className="w-4 h-4 mr-2" />
                Nuevo Proveedor
              </Button>
            </div>
          </div>

          <ResumenProveedores />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Proveedores</CardTitle>
                <Package className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{proveedores.length}</div>
                <p className="text-xs text-muted-foreground">Proveedores registrados</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Proveedores Activos</CardTitle>
                <Package className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{proveedores.filter((p) => p.activo).length}</div>
                <p className="text-xs text-muted-foreground">En operación</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Nuevos este mes</CardTitle>
                <Plus className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {
                    proveedores.filter((p) => {
                      const created = new Date(p.created_at || Date.now())
                      const now = new Date()
                      return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear()
                    }).length
                  }
                </div>
                <p className="text-xs text-muted-foreground">
                  Registrados en {new Date().toLocaleDateString("es-ES", { month: "long" })}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre, contacto o email..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Lista de Proveedores</CardTitle>
              <CardDescription>
                Mostrando {proveedoresFiltrados.length} de {proveedores.length} proveedores
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-muted-foreground">Cargando proveedores...</p>
                  </div>
                </div>
              ) : proveedoresFiltrados.length === 0 ? (
                <div className="text-center py-12">
                  <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No se encontraron proveedores</p>
                  <Button className="mt-4" onClick={() => router.push("/proveedores/nuevo")}>
                    <Plus className="w-4 h-4 mr-2" />
                    Crear primer proveedor
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {proveedoresFiltrados.map((proveedor) => (
                    <div
                      key={proveedor.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-lg">{proveedor.nombre}</h3>
                          {proveedor.activo && <Badge variant="secondary">Activo</Badge>}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm text-muted-foreground">
                          {proveedor.contacto && (
                            <div className="flex items-center gap-2">
                              <Package className="h-4 w-4" />
                              {proveedor.contacto}
                            </div>
                          )}
                          {proveedor.email && (
                            <div className="flex items-center gap-2">
                              <Mail className="h-4 w-4" />
                              {proveedor.email}
                            </div>
                          )}
                          {proveedor.telefono && (
                            <div className="flex items-center gap-2">
                              <Phone className="h-4 w-4" />
                              {proveedor.telefono}
                            </div>
                          )}
                        </div>
                        {proveedor.direccion && (
                          <p className="text-sm text-muted-foreground mt-1">{proveedor.direccion}</p>
                        )}
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleVerDetalles(proveedor.id); }}>
                            <Eye className="mr-2 h-4 w-4" />
                            Ver detalles
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleEditar(proveedor.id); }}>
                            <Edit className="mr-2 h-4 w-4" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            className="text-destructive" 
                            onClick={(e) => { e.stopPropagation(); handleEliminar(proveedor.id); }}
                            disabled={eliminando === proveedor.id}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            {eliminando === proveedor.id ? "Eliminando..." : "Eliminar"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  )
}

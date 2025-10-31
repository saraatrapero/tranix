"use client"

import { useState, useEffect } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Search, Users, UserPlus, Shield, Trash2, Edit } from "lucide-react"
import { getAdminUsuarios, updateUsuarioRole, deleteAdminUsuario } from "@/app/actions/admin-usuarios-actions"
import { useRouter } from "next/navigation"
import { toast } from "@/hooks/use-toast"
import { DepartamentoCombobox } from "@/components/configuracion/departamento-combobox"

export default function AdminUsuariosPage() {
  const router = useRouter()
  const [usuarios, setUsuarios] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null)

  const cargarUsuarios = async () => {
    setLoading(true)
    const result = await getAdminUsuarios()
    if (result.success) {
      console.log("[v0] Admin usuarios cargados:", result.data.length)
      setUsuarios(result.data)
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudieron cargar los usuarios",
        variant: "destructive",
      })
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarUsuarios()
  }, [])

  useEffect(() => {
    const handleFocus = () => {
      console.log("[v0] Page focused, refreshing usuarios")
      cargarUsuarios()
    }
    window.addEventListener("focus", handleFocus)
    return () => window.removeEventListener("focus", handleFocus)
  }, [])

  const handleRoleChange = async (userId: string, newRole: string) => {
    const result = await updateUsuarioRole(userId, newRole)
    if (result.success) {
      toast({
        title: "Éxito",
        description: "Role actualizado correctamente",
      })
      cargarUsuarios()
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo actualizar el role",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async () => {
    if (!deleteUserId) return

    const result = await deleteAdminUsuario(deleteUserId)
    if (result.success) {
      toast({
        title: "Éxito",
        description: "Usuario eliminado correctamente",
      })
      setDeleteUserId(null)
      cargarUsuarios()
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo eliminar el usuario",
        variant: "destructive",
      })
    }
  }

  const usuariosFiltrados = usuarios.filter((usuario) => {
    if (!searchQuery) return true
    const query = searchQuery.toLowerCase()
    return (
      usuario.full_name?.toLowerCase().includes(query) ||
      usuario.email?.toLowerCase().includes(query) ||
      usuario.role?.toLowerCase().includes(query)
    )
  })

  const totalUsuarios = usuarios.length
  const adminCount = usuarios.filter((u) => u.role === "admin").length
  const premiumCount = usuarios.filter((u) => u.role === "premium").length

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case "admin":
        return "destructive"
      case "premium":
        return "default"
      default:
        return "secondary"
    }
  }

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "admin":
        return "Administrador"
      case "premium":
        return "Premium"
      default:
        return "Estándar"
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Gestión de Usuarios</h1>
              <p className="text-muted-foreground">Administración de usuarios y permisos del sistema</p>
            </div>
            <Button onClick={() => router.push("/admin/usuarios/nuevo")}>
              <UserPlus className="w-4 h-4 mr-2" />
              Nuevo Usuario
            </Button>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Usuarios</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalUsuarios}</div>
                <p className="text-xs text-muted-foreground">Usuarios registrados</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Administradores</CardTitle>
                <Shield className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{adminCount}</div>
                <p className="text-xs text-muted-foreground">Con acceso completo</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Premium</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{premiumCount}</div>
                <p className="text-xs text-muted-foreground">Usuarios premium</p>
              </CardContent>
            </Card>
          </div>

          {/* Search */}
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre, email o role..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Users List */}
          <Card>
            <CardHeader>
              <CardTitle>Lista de Usuarios</CardTitle>
              <CardDescription>
                Mostrando {usuariosFiltrados.length} de {totalUsuarios} usuarios
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-muted-foreground">Cargando usuarios...</p>
                  </div>
                </div>
              ) : usuariosFiltrados.length === 0 ? (
                <div className="text-center py-12">
                  <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No se encontraron usuarios</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {usuariosFiltrados.map((usuario) => (
                    <div
                      key={usuario.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-lg">{usuario.full_name || "Sin nombre"}</h3>
                          <Badge variant={getRoleBadgeVariant(usuario.role)}>{getRoleLabel(usuario.role)}</Badge>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          <p>ID: {usuario.id}</p>
                          <p>Creado: {new Date(usuario.created_at).toLocaleDateString("es-ES")}</p>
                          <div className="mt-2">
                            <DepartamentoCombobox
                              value={usuario.departamento}
                              onChange={async (id) => {
                                await updateUsuarioRole(usuario.id, usuario.role, id)
                                cargarUsuarios()
                              }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button 
                          variant="outline" 
                          size="icon" 
                          onClick={() => router.push(`/admin/usuarios/${usuario.id}/editar`)}
                          title="Editar usuario"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Select value={usuario.role} onValueChange={(value) => handleRoleChange(usuario.id, value)}>
                          <SelectTrigger className="w-[140px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="standard">Estándar</SelectItem>
                            <SelectItem value="premium">Premium</SelectItem>
                            <SelectItem value="admin">Administrador</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button variant="outline" size="icon" onClick={() => setDeleteUserId(usuario.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteUserId} onOpenChange={() => setDeleteUserId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Estás seguro?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El usuario será eliminado permanentemente del sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

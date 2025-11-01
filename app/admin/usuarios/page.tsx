"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { Search, UserPlus, Shield, Trash2, Edit, MoreVertical, UserX, UserCheck } from "lucide-react"
import { 
  getUsuariosSistema, 
  eliminarUsuarioSistema,
  actualizarUsuarioSistema 
} from "@/app/actions/usuarios-sistema-actions"
import { useRouter } from "next/navigation"
import { toast } from "@/hooks/use-toast"

interface Usuario {
  id: string
  username: string
  email: string
  nombre: string
  apellidos: string
  telefono?: string
  activo: boolean
  roles: string[]
  created_at: string
  ultimo_acceso?: string
}

export default function AdminUsuariosPage() {
  const router = useRouter()
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null)

  const cargarUsuarios = async () => {
    setLoading(true)
    const result = await getUsuariosSistema()
    if (result.success && result.data) {
      console.log("[AdminUsuarios] Usuarios cargados:", result.data.length)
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

  const handleToggleActivo = async (usuario: Usuario) => {
    const result = await actualizarUsuarioSistema(usuario.id, {
      activo: !usuario.activo
    })

    if (result.success) {
      toast({
        title: "Éxito",
        description: `Usuario ${usuario.activo ? "desactivado" : "activado"} correctamente`,
      })
      cargarUsuarios()
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo actualizar el usuario",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async () => {
    if (!deleteUserId) return

    const result = await eliminarUsuarioSistema(deleteUserId)
    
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
      usuario.username.toLowerCase().includes(query) ||
      usuario.email.toLowerCase().includes(query) ||
      usuario.nombre.toLowerCase().includes(query) ||
      usuario.apellidos.toLowerCase().includes(query) ||
      usuario.roles.some(r => r.toLowerCase().includes(query))
    )
  })

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      admin: "bg-red-500",
      conductor: "bg-blue-500",
      almacenero: "bg-green-500",
      contable: "bg-purple-500",
      comercial: "bg-orange-500",
    }
    return colors[role] || "bg-gray-500"
  }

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

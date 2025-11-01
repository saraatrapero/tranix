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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Usuarios del Sistema</h1>
          <p className="text-muted-foreground mt-1">
            Gestiona usuarios, roles y permisos
          </p>
        </div>
        <Button onClick={() => router.push("/admin/usuarios/nuevo")}>
          <UserPlus className="mr-2 h-4 w-4" />
          Nuevo Usuario
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Usuarios</CardTitle>
          <CardDescription>
            {loading ? "Cargando..." : `${usuariosFiltrados.length} usuarios encontrados`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por usuario, email, nombre o rol..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {loading ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground">Cargando usuarios...</p>
              </div>
            ) : usuariosFiltrados.length === 0 ? (
              <div className="text-center py-8">
                <Shield className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No se encontraron usuarios</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usuariosFiltrados.map((usuario) => (
                    <TableRow key={usuario.id}>
                      <TableCell className="font-medium">{usuario.username}</TableCell>
                      <TableCell>{usuario.nombre} {usuario.apellidos}</TableCell>
                      <TableCell>{usuario.email}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {usuario.roles.map((rol) => (
                            <Badge key={rol} className={`${getRoleBadgeColor(rol)} text-white`}>
                              {rol}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={usuario.activo ? "default" : "secondary"}>
                          {usuario.activo ? "Activo" : "Inactivo"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => router.push(`/admin/usuarios/${usuario.id}`)}>
                              <Edit className="mr-2 h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleToggleActivo(usuario)}>
                              {usuario.activo ? (
                                <>
                                  <UserX className="mr-2 h-4 w-4" />
                                  Desactivar
                                </>
                              ) : (
                                <>
                                  <UserCheck className="mr-2 h-4 w-4" />
                                  Activar
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setDeleteUserId(usuario.id)} className="text-destructive">
                              <Trash2 className="mr-2 h-4 w-4" />
                              Eliminar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteUserId} onOpenChange={(open) => !open && setDeleteUserId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar usuario?</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Estás seguro de que deseas eliminar este usuario? Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

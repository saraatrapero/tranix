"use client"

import type React from "react"

import { useState } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { ArrowLeft, UserPlus } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "@/hooks/use-toast"
import { createAdminUsuario } from "@/app/actions/admin-usuarios-actions"

const MODULOS_DISPONIBLES = [
  { id: "dashboard", label: "Dashboard" },
  { id: "articulos", label: "Artículos" },
  { id: "clientes", label: "Clientes" },
  { id: "pedidos", label: "Pedidos" },
  { id: "reservas", label: "Reservas" },
  { id: "facturacion", label: "Facturación" },
  { id: "proveedores", label: "Proveedores" },
  { id: "admin", label: "Administración" },
]

const ROLES_PRESETS = {
  admin: ["dashboard", "articulos", "clientes", "pedidos", "reservas", "facturacion", "proveedores", "admin"],
  premium: ["dashboard", "articulos", "clientes", "pedidos", "reservas", "facturacion"],
  conductor: ["facturacion"],
  standard: ["dashboard", "pedidos", "reservas"],
}

export default function NuevoUsuarioPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "standard",
    departamento: "",
    modulos_permitidos: [] as string[],
  })

  const handleRoleChange = (role: string) => {
    setFormData({
      ...formData,
      role,
      modulos_permitidos: ROLES_PRESETS[role as keyof typeof ROLES_PRESETS] || [],
    })
  }

  const handleModuloToggle = (moduloId: string) => {
    setFormData({
      ...formData,
      modulos_permitidos: formData.modulos_permitidos.includes(moduloId)
        ? formData.modulos_permitidos.filter((m) => m !== moduloId)
        : [...formData.modulos_permitidos, moduloId],
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.full_name || !formData.email || !formData.password) {
      toast({
        title: "Error",
        description: "Por favor completa todos los campos obligatorios",
        variant: "destructive",
      })
      return
    }

    if (formData.password.length < 6) {
      toast({
        title: "Error",
        description: "La contraseña debe tener al menos 6 caracteres",
        variant: "destructive",
      })
      return
    }

    if (formData.modulos_permitidos.length === 0) {
      toast({
        title: "Error",
        description: "Debes seleccionar al menos un módulo",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    const result = await createAdminUsuario(formData)

    if (result.success) {
      toast({
        title: "Éxito",
        description: "Usuario creado correctamente",
      })
      router.push("/admin/usuarios")
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo crear el usuario",
        variant: "destructive",
      })
    }
    setLoading(false)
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
              <h1 className="text-3xl font-bold tracking-tight">Nuevo Usuario</h1>
              <p className="text-muted-foreground">Crear un nuevo usuario del sistema</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Información Personal</CardTitle>
                <CardDescription>Datos básicos del usuario</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="full_name">
                    Nombre Completo <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="full_name"
                    placeholder="Juan Pérez García"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">
                    Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="usuario@empresa.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">
                    Contraseña <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Mínimo 6 caracteres"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="departamento">Departamento</Label>
                  <Input
                    id="departamento"
                    placeholder="Ej: Logística, Ventas, Conductores..."
                    value={formData.departamento}
                    onChange={(e) => setFormData({ ...formData, departamento: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">Para conductores, escribe "Conductores" o "Logística"</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Permisos y Acceso</CardTitle>
                <CardDescription>Define el rol y los módulos a los que tendrá acceso</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="role">
                    Rol <span className="text-destructive">*</span>
                  </Label>
                  <Select value={formData.role} onValueChange={handleRoleChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="standard">Estándar</SelectItem>
                      <SelectItem value="premium">Premium</SelectItem>
                      <SelectItem value="conductor">Conductor</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Los conductores solo verán albaranes asignados a ellos
                  </p>
                </div>

                <div className="space-y-3">
                  <Label>Módulos Permitidos</Label>
                  <div className="grid grid-cols-2 gap-3">
                    {MODULOS_DISPONIBLES.map((modulo) => (
                      <div key={modulo.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={modulo.id}
                          checked={formData.modulos_permitidos.includes(modulo.id)}
                          onCheckedChange={() => handleModuloToggle(modulo.id)}
                        />
                        <label
                          htmlFor={modulo.id}
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                        >
                          {modulo.label}
                        </label>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Selecciona los módulos a los que este usuario tendrá acceso
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="flex gap-3">
              <Button type="submit" disabled={loading}>
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Creando...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4 mr-2" />
                    Crear Usuario
                  </>
                )}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancelar
              </Button>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

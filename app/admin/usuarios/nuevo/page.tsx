"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { ArrowLeft, UserPlus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { toast } from "@/hooks/use-toast"
import { crearUsuarioSistema, getRoles, type PermisoAdHoc } from "@/app/actions/usuarios-sistema-actions"
import { SelectorAdHoc } from "@/components/usuarios/selector-ad-hoc"
import { Sidebar } from "@/components/sidebar"

interface Rol {
  id: string
  nombre: string
  descripcion: string
}

export default function NuevoUsuarioPage() {
  const router = useRouter()
  const volver = useVolver("/admin/usuarios")
  const [loading, setLoading] = useState(false)
  const [roles, setRoles] = useState<Rol[]>([])
  const [adHoc, setAdHoc] = useState(false)
  const [permisosAdHoc, setPermisosAdHoc] = useState<PermisoAdHoc[]>([])
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    confirmPassword: "",
    email: "",
    nombre: "",
    apellidos: "",
    telefono: "",
    rolesIds: [] as string[],
  })

  useEffect(() => {
    cargarRoles()
  }, [])

  const cargarRoles = async () => {
    const result = await getRoles()
    if (result.success && result.data) {
      setRoles(result.data)
    }
  }

  const handleRoleToggle = (rolId: string) => {
    setFormData({
      ...formData,
      rolesIds: formData.rolesIds.includes(rolId)
        ? formData.rolesIds.filter((id) => id !== rolId)
        : [...formData.rolesIds, rolId],
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validaciones
    if (!formData.username || !formData.password || !formData.email || !formData.nombre || !formData.apellidos) {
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

    if (formData.password !== formData.confirmPassword) {
      toast({
        title: "Error",
        description: "Las contraseñas no coinciden",
        variant: "destructive",
      })
      return
    }

    if (adHoc && !permisosAdHoc.some((p) => p.puede_ver)) {
      toast({
        title: "Error",
        description: "Con el rol ad hoc, marca al menos un módulo",
        variant: "destructive",
      })
      return
    }

    if (!adHoc && formData.rolesIds.length === 0) {
      toast({
        title: "Error",
        description: "Debes seleccionar al menos un rol",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    const { confirmPassword, ...datosUsuario } = formData
    const result = await crearUsuarioSistema(
      adHoc ? { ...datosUsuario, rolesIds: [], adHoc: permisosAdHoc } : datosUsuario,
    )

    if (result.success) {
      toast({
        title: "Éxito",
        description: "Usuario creado correctamente",
      })
      volver()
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
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nombre">
                  Nombre <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="nombre"
                  placeholder="Juan"
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="apellidos">
                  Apellidos <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="apellidos"
                  placeholder="Pérez García"
                  value={formData.apellidos}
                  onChange={(e) => setFormData({ ...formData, apellidos: e.target.value })}
                  required
                />
              </div>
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
              <Label htmlFor="telefono">Teléfono</Label>
              <Input
                id="telefono"
                type="tel"
                placeholder="+34 600 000 000"
                value={formData.telefono}
                onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Credenciales de Acceso</CardTitle>
            <CardDescription>Nombre de usuario y contraseña</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">
                Nombre de Usuario <span className="text-destructive">*</span>
              </Label>
              <Input
                id="username"
                placeholder="juanperez"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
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
              <Label htmlFor="confirmPassword">
                Confirmar Contraseña <span className="text-destructive">*</span>
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Repite la contraseña"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                required
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Roles y Permisos</CardTitle>
            <CardDescription>
              Selecciona los roles que tendrá el usuario <span className="text-destructive">*</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {roles.length === 0 ? (
              <p className="text-sm text-muted-foreground">Cargando roles...</p>
            ) : (
              roles.map((rol) => (
                <div key={rol.id} className={`flex items-start space-x-3 p-3 border rounded-lg ${adHoc ? "opacity-50" : ""}`}>
                  <Checkbox
                    id={`rol-${rol.id}`}
                    checked={!adHoc && formData.rolesIds.includes(rol.id)}
                    disabled={adHoc}
                    onCheckedChange={() => handleRoleToggle(rol.id)}
                  />
                  <div className="space-y-1">
                    <Label htmlFor={`rol-${rol.id}`} className="font-semibold cursor-pointer">
                      {rol.nombre}
                    </Label>
                    <p className="text-sm text-muted-foreground">{rol.descripcion}</p>
                  </div>
                </div>
              ))
            )}

            <div className={`space-y-3 p-3 border rounded-lg ${adHoc ? "border-primary" : ""}`}>
              <div className="flex items-start space-x-3">
                <Checkbox id="rol-ad-hoc" checked={adHoc} onCheckedChange={(v) => setAdHoc(v === true)} />
                <div className="space-y-1">
                  <Label htmlFor="rol-ad-hoc" className="font-semibold cursor-pointer">
                    ad hoc
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Elige tú los módulos que verá este usuario y qué puede hacer en cada uno, en lugar de usar un rol fijo.
                  </p>
                </div>
              </div>
              {adHoc && <SelectorAdHoc valor={permisosAdHoc} onChange={setPermisosAdHoc} />}
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-4">
          <Button type="submit" disabled={loading}>
            <UserPlus className="mr-2 h-4 w-4" />
            {loading ? "Creando..." : "Crear Usuario"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()} disabled={loading}>
            Cancelar
          </Button>
        </div>
      </form>
        </main>
      </div>
    </div>
  )
}

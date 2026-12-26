"use client"

import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft, Save, Key } from "lucide-react"
import { getUsuarioSistemaById, actualizarUsuarioSistema, getRoles, getPermisosAdHoc, type PermisoAdHoc } from "@/app/actions/usuarios-sistema-actions"
import { SelectorAdHoc } from "@/components/usuarios/selector-ad-hoc"
import { toast } from "@/hooks/use-toast"
import { Separator } from "@/components/ui/separator"

/** Nombre con el que se muestra el rol ad hoc (ver usuarios-sistema-actions) */
const AD_HOC = "ad hoc"

export default function EditarUsuarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const volver = useVolver("/admin/usuarios")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [usuario, setUsuario] = useState<any>(null)
  
  // Formulario de datos
  const [nombre, setNombre] = useState("")
  const [apellidos, setApellidos] = useState("")
  const [email, setEmail] = useState("")
  const [telefono, setTelefono] = useState("")
  const [role, setRole] = useState("standard")
  const [roles, setRoles] = useState<any[]>([])
  const [permisosAdHoc, setPermisosAdHoc] = useState<PermisoAdHoc[]>([])
  
  // Formulario de contraseña
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [updatingPassword, setUpdatingPassword] = useState(false)

  useEffect(() => {
    cargarUsuario()
    cargarRoles()
  }, [id])

  const cargarRoles = async () => {
    const result = await getRoles()
    if (result.success && result.data) {
      setRoles(result.data)
    }
  }

  const cargarUsuario = async () => {
    setLoading(true)
    
    // Validar que id sea un UUID válido para evitar queries con valores inválidos
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(id)) {
      toast({
        title: "Error",
        description: "ID de usuario inválido",
        variant: "destructive",
      })
      volver()
      setLoading(false)
      return
    }

    const result = await getUsuarioSistemaById(id)
    if (result.success && result.data) {
      const user = result.data
      setUsuario(user)
      setNombre(user.nombre || "")
      setApellidos(user.apellidos || "")
      setEmail(user.email || "")
      setTelefono(user.telefono || "")
      setRole(user.roles?.[0] || "admin")
      if (user.roles?.[0] === AD_HOC) {
        const p = await getPermisosAdHoc(id)
        setPermisosAdHoc(p.data || [])
      }
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo cargar el usuario",
        variant: "destructive",
      })
      volver()
    }
    setLoading(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    // Validar UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(id)) {
      toast({
        title: "Error",
        description: "ID de usuario inválido",
        variant: "destructive",
      })
      setSaving(false)
      return
    }

    if (role === AD_HOC) {
      if (!permisosAdHoc.some((p) => p.puede_ver)) {
        toast({ title: "Error", description: "Con el rol ad hoc, marca al menos un módulo", variant: "destructive" })
        setSaving(false)
        return
      }
      const r = await actualizarUsuarioSistema(id, { nombre, apellidos, email, telefono, adHoc: permisosAdHoc })
      if (r.success) {
        toast({ title: "Éxito", description: "Usuario actualizado correctamente" })
        volver()
      } else {
        toast({ title: "Error", description: r.error || "No se pudo actualizar el usuario", variant: "destructive" })
      }
      setSaving(false)
      return
    }

    const selectedRole = roles.find(r => r.nombre === role)
    const roleId = selectedRole?.id

    if (!roleId) {
      toast({
        title: "Error",
        description: "Rol seleccionado no válido",
        variant: "destructive",
      })
      setSaving(false)
      return
    }

    const result = await actualizarUsuarioSistema(id, {
      nombre,
      apellidos,
      email,
      telefono,
      rolesIds: [roleId],
    })

    if (result.success) {
      toast({
        title: "Éxito",
        description: "Usuario actualizado correctamente",
      })
      volver()
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo actualizar el usuario",
        variant: "destructive",
      })
    }
    setSaving(false)
  }

  const handleUpdatePassword = async () => {
    if (!newPassword) {
      toast({
        title: "Error",
        description: "Ingresa una nueva contraseña",
        variant: "destructive",
      })
      return
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: "Error",
        description: "Las contraseñas no coinciden",
        variant: "destructive",
      })
      return
    }

    if (newPassword.length < 6) {
      toast({
        title: "Error",
        description: "La contraseña debe tener al menos 6 caracteres",
        variant: "destructive",
      })
      return
    }

    setUpdatingPassword(true)

    // Validar UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(id)) {
      toast({
        title: "Error",
        description: "ID de usuario inválido",
        variant: "destructive",
      })
      setUpdatingPassword(false)
      return
    }

    const result = await actualizarUsuarioSistema(id, {
      password: newPassword,
    })

    if (result.success) {
      toast({
        title: "Éxito",
        description: "Contraseña actualizada correctamente",
      })
      setNewPassword("")
      setConfirmPassword("")
    } else {
      toast({
        title: "Error",
        description: result.error || "No se pudo actualizar la contraseña",
        variant: "destructive",
      })
    }
    setUpdatingPassword(false)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando usuario...</p>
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
            <Button variant="ghost" size="icon" onClick={() => volver()}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Editar Usuario</h1>
              <p className="text-muted-foreground">Modificar datos del usuario</p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Formulario de datos personales */}
            <Card>
              <CardHeader>
                <CardTitle>Datos Personales</CardTitle>
                <CardDescription>Información básica del usuario</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="nombre">Nombre *</Label>
                      <Input
                        id="nombre"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="apellidos">Apellidos *</Label>
                      <Input
                        id="apellidos"
                        value={apellidos}
                        onChange={(e) => setApellidos(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email *</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="telefono">Teléfono</Label>
                    <Input
                      id="telefono"
                      type="tel"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="+34 600 000 000"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Select value={role} onValueChange={setRole}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {roles.map((r) => (
                          <SelectItem key={r.id} value={r.nombre}>
                            {r.nombre}
                          </SelectItem>
                        ))}
                        <SelectItem value={AD_HOC}>ad hoc (elegir módulos)</SelectItem>
                      </SelectContent>
                    </Select>
                    {role === AD_HOC && <SelectorAdHoc valor={permisosAdHoc} onChange={setPermisosAdHoc} />}
                  </div>

                  <Separator />

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => volver()}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={saving}>
                      <Save className="w-4 h-4 mr-2" />
                      {saving ? "Guardando..." : "Guardar Cambios"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Formulario de cambio de contraseña */}
            <Card>
              <CardHeader>
                <CardTitle>Cambiar Contraseña</CardTitle>
                <CardDescription>Establecer nueva contraseña para el usuario</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="newPassword">Nueva Contraseña</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repetir contraseña"
                  />
                </div>

                <Button 
                  onClick={handleUpdatePassword} 
                  disabled={updatingPassword || !newPassword}
                  className="w-full"
                >
                  <Key className="w-4 h-4 mr-2" />
                  {updatingPassword ? "Actualizando..." : "Actualizar Contraseña"}
                </Button>

                <p className="text-xs text-muted-foreground">
                  La contraseña se encriptará antes de guardarla en la base de datos.
                </p>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  )
}

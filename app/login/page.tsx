"use client"

import type React from "react"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useRouter } from "next/navigation"
import { useState, useEffect } from "react"
import { AlertCircle, Info, Lock, Mail } from "lucide-react"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [needsSetup, setNeedsSetup] = useState(false)
  const [isSettingUp, setIsSettingUp] = useState(false)
  const [setupMessage, setSetupMessage] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    checkAdminExists()
  }, [])

  const checkAdminExists = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase.from("profiles").select("id").eq("role", "admin").limit(1)

      if (error || !data || data.length === 0) {
        setNeedsSetup(true)
      }
    } catch (err) {
      console.error("Error checking admin:", err)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      
      if (error) throw error

      // Verificar que el usuario tenga un perfil y rol
      if (data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single()

        if (!profile) {
          await supabase.auth.signOut()
          throw new Error("Usuario sin perfil asignado. Contacta al administrador.")
        }

        router.push("/")
        router.refresh()
      }
    } catch (error: unknown) {
      if (error instanceof Error) {
        if (error.message.includes("Invalid login credentials")) {
          setError("Email o contraseña incorrectos")
        } else if (error.message.includes("Email not confirmed")) {
          setError("Debes confirmar tu email antes de iniciar sesión")
        } else {
          setError(error.message)
        }
      } else {
        setError("Error al iniciar sesión")
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleQuickSetup = async () => {
    setIsSettingUp(true)
    setSetupMessage(null)
    setError(null)

    try {
      const response = await fetch("/api/setup-admin")
      const data = await response.json()

      if (data.success) {
        setSetupMessage(data.message)
        setNeedsSetup(false)
        setEmail("admin@empresa.com")
        setPassword("admin123")
      } else {
        setError(data.error || "Error al crear usuario administrador")
      }
    } catch (err) {
      setError("Error de conexión al servidor")
    } finally {
      setIsSettingUp(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-muted p-6">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-1">
          <CardTitle className="text-3xl font-bold text-center">Tranix</CardTitle>
          <CardDescription className="text-center">
            Gestión de alquileres y reservas
          </CardDescription>
        </CardHeader>
        <CardContent>
          {needsSetup && (
            <Alert className="mb-6 bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
              <Info className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-800 dark:text-blue-200">
                <div className="space-y-3">
                  <p>
                    <strong>Primera vez aquí?</strong> Necesitas crear un usuario administrador para comenzar.
                  </p>
                  <Button 
                    onClick={handleQuickSetup} 
                    disabled={isSettingUp} 
                    className="w-full" 
                    size="sm"
                    variant="outline"
                  >
                    {isSettingUp ? "Creando usuario..." : "Crear Administrador"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Se creará el usuario: admin@empresa.com con contraseña: admin123
                  </p>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {setupMessage && (
            <Alert className="mb-6 bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800">
              <AlertDescription className="text-green-800 dark:text-green-200">
                ✓ {setupMessage} Puedes iniciar sesión ahora.
              </AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="usuario@empresa.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10"
                  autoComplete="email"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10"
                  autoComplete="current-password"
                />
              </div>
            </div>
            
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Iniciando sesión..." : "Iniciar Sesión"}
            </Button>

            {!needsSetup && (
              <div className="mt-6 p-4 bg-muted/50 rounded-lg border text-xs space-y-2">
                <p className="font-semibold text-sm">Credenciales de prueba:</p>
                <div className="space-y-1">
                  <p className="flex items-center justify-between">
                    <span className="text-muted-foreground">Email:</span>
                    <span className="font-mono font-medium">admin@empresa.com</span>
                  </p>
                  <p className="flex items-center justify-between">
                    <span className="text-muted-foreground">Contraseña:</span>
                    <span className="font-mono font-medium">admin123</span>
                  </p>
                </div>
                <p className="text-xs text-muted-foreground italic mt-2">
                  Recuerda cambiar estas credenciales en producción
                </p>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

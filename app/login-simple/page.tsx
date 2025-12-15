"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, LogIn, Settings } from "lucide-react"
import { loginSimple, ensureAdminUser, diagnosticarConfiguracion } from "@/app/actions/auth-simple-actions"

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [diagnosing, setDiagnosing] = useState(false)

  // Verificar si ya hay sesión
  useEffect(() => {
    const checkSession = () => {
      const cookies = document.cookie.split(';')
      const sessionCookie = cookies.find(c => c.trim().startsWith('user_session='))
      
      if (sessionCookie) {
        console.log("[Login] Ya hay sesión activa, redirigiendo...")
        window.location.href = "/"
      }
    }
    
    checkSession()
  }, [])

  const handleDiagnose = async () => {
    setDiagnosing(true)
    setError("")

    try {
      console.log("[Diagnóstico] Verificando configuración del sistema...")
      
      // Primero ejecutar el diagnóstico de configuración
      const configDiag = await diagnosticarConfiguracion()
      console.log("[Diagnóstico] Resultado:", configDiag)
      
      let mensaje = "Diagnóstico de Configuración:\n"
      mensaje += `✓ URL Supabase: ${configDiag.supabase_url ? '✅' : '❌'}\n`
      mensaje += `✓ Key Supabase: ${configDiag.supabase_key ? '✅' : '❌'}\n`
      mensaje += `✓ Cliente creado: ${configDiag.cliente_creado ? '✅' : '❌'}\n`
      mensaje += `✓ Conexión exitosa: ${configDiag.conexion_exitosa ? '✅' : '❌'}\n`
      
      if (configDiag.error) {
        mensaje += `⚠️ Error: ${configDiag.error}\n`
      }
      
      // Luego verificar el usuario admin
      const result = await ensureAdminUser()
      mensaje += `\nUsuario Admin: ${result.success ? '✅' : '⚠️'} ${result.message}`

      setError(mensaje)
    } catch (err) {
      console.error("[Diagnóstico] Error:", err)
      setError("Error ejecutando diagnóstico")
    } finally {
      setDiagnosing(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const result = await loginSimple(username, password)

      if (result.success) {
        console.log("[Login] Login exitoso, redirigiendo...")
        // Usar window.location para forzar recarga completa y que la cookie se envíe
        window.location.href = "/"
      } else {
        setError(result.error || "Error al iniciar sesión")
        setLoading(false)
      }
    } catch (err) {
      console.error("[Login] Error:", err)
      setError("Error al iniciar sesión")
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">Iniciar Sesión</CardTitle>
          <CardDescription className="text-center">
            Ingresa tu usuario y contraseña para acceder al sistema
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="whitespace-pre-line">{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="username">Usuario</Label>
              <Input
                id="username"
                type="text"
                placeholder="admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={loading}
                autoComplete="username"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                autoComplete="current-password"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
                  Iniciando sesión...
                </>
              ) : (
                <>
                  <LogIn className="mr-2 h-4 w-4" />
                  Iniciar Sesión
                </>
              )}
            </Button>

            <div className="text-sm text-center text-muted-foreground mt-4">
              <p className="font-medium">Credenciales por defecto:</p>
              <p className="mt-1">Usuario: admin</p>
              <p>Contraseña: admin123</p>
              
              <div className="mt-4 pt-4 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDiagnose}
                  disabled={diagnosing || loading}
                  className="w-full"
                >
                  {diagnosing ? (
                    <>
                      <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
                      Diagnosticando...
                    </>
                  ) : (
                    <>
                      <Settings className="mr-2 h-4 w-4" />
                      Diagnosticar Sistema
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

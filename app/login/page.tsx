"use client"
import { logger } from "@/lib/logger"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, LogIn } from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)

  // Marcar como montado para evitar problemas de hidratación
  useEffect(() => {
    setMounted(true)
    logger.log("[Login] Componente montado correctamente")
  }, [])

  // Verificar si ya hay sesión
  useEffect(() => {
    if (!mounted) return
    
    const checkSession = () => {
      const cookies = document.cookie.split(';')
      const sessionCookie = cookies.find(c => c.trim().startsWith('user_session='))
      
      if (sessionCookie) {
        logger.log("[Login] Ya hay sesión activa, redirigiendo...")
        window.location.href = "/"
      }
    }
    
    checkSession()
  }, [mounted])


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    logger.log("[Login] handleSubmit llamado - username:", username)
    setError("")
    setLoading(true)

    try {
      logger.log("[Login] Enviando credenciales a /api/auth/login...")
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password }),
      })
      const result = await response.json()
      logger.log("[Login] Resultado:", result)

      if (result.success) {
        logger.log("[Login] Login exitoso, redirigiendo al dashboard...")
        window.location.href = "/"
      } else {
        setError(result.error || "Error al iniciar sesión")
        setLoading(false)
      }
    } catch (err) {
      console.error("[Login] Error:", err)
      setError("Error al iniciar sesión: " + String(err))
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-100 p-4">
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
                <AlertDescription>{error}</AlertDescription>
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

          </form>
        </CardContent>
      </Card>
    </div>
  )
}

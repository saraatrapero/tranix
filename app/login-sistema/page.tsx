"use client"

import { useState, FormEvent, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, LogIn } from "lucide-react"
import Image from "next/image"
import { loginAction } from "@/app/actions/auth-sistema-actions"

export default function LoginSistemaPage() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [initializing, setInitializing] = useState(true)

  // Auto-inicializar admin al cargar la página (solo una vez)
  useEffect(() => {
    const initAdmin = async () => {
      // Solo inicializar si es la primera vez
      const alreadyInit = sessionStorage.getItem("admin_initialized")
      if (alreadyInit) {
        setInitializing(false)
        return
      }

      try {
        console.log("[LoginSistema] Inicializando admin...")
        await fetch("/api/generate-hash?update=true")
        sessionStorage.setItem("admin_initialized", "true")
        console.log("[LoginSistema] Admin inicializado")
      } catch (err) {
        console.error("[LoginSistema] Error al inicializar:", err)
      } finally {
        setInitializing(false)
      }
    }
    initAdmin()
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const result = await loginAction(username, password)

      if (result.success) {
        console.log("[LoginSistema] Login exitoso, redirigiendo...")
        // Redirigir usando window.location para forzar recarga completa
        window.location.href = "/"
      } else {
        setError(result.error || "Error al iniciar sesión")
        setLoading(false)
      }
    } catch (err) {
      console.error("[LoginSistema] Error:", err)
      setError("Error al iniciar sesión")
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center">
              <LogIn className="w-10 h-10 text-primary" />
            </div>
          </div>
          <CardTitle className="text-3xl font-bold">Iniciar Sesión</CardTitle>
          <CardDescription>
            Ingresa con tu usuario y contraseña del sistema
          </CardDescription>
        </CardHeader>
        <CardContent>
          {initializing ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-sm text-muted-foreground">Inicializando sistema...</p>
            </div>
          ) : (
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
                placeholder="Nombre de usuario"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                disabled={loading}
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
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              <LogIn className="mr-2 h-4 w-4" />
              {loading ? "Iniciando sesión..." : "Iniciar Sesión"}
            </Button>
          </form>
          )}

          <div className="mt-6 text-center text-sm text-muted-foreground">
            <p>Usuario por defecto: <strong>admin</strong></p>
            <p>Contraseña: <strong>admin123</strong></p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

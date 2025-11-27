"use client"

import { createClient } from "@/utils/supabase/client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const supabase = createClient()

  const handleSignIn = async (e: React.FormEvent) => {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="w-full max-w-md mx-auto">
          <div className="bg-white shadow-xl rounded-xl p-8">
            <h1 className="text-3xl font-bold mb-2 text-center">Iniciar Sesión</h1>
            <p className="text-gray-500 mb-6 text-center">Introduce tu email y contraseña para acceder a tu cuenta.</p>
            <form onSubmit={handleSignIn} className="space-y-5">
              <div>
                <Label htmlFor="email" className="block mb-1">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full border-gray-300 focus:border-blue-600 focus:ring-blue-600"
                  autoFocus
                />
              </div>
              <div>
                <Label htmlFor="password" className="block mb-1">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full border-gray-300 focus:border-blue-600 focus:ring-blue-600"
                />
              </div>
              {error && (
                <div className="text-red-600 text-sm font-medium border border-red-200 rounded p-2 bg-red-50 text-center">
                  {error}
                </div>
              )}
              <Button type="submit" className="w-full mt-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded-lg shadow">Acceder</Button>
            </form>
          </div>
        </div>
      </div>
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
            <Button type="submit" className="w-full">
              Iniciar Sesión
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

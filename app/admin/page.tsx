"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Package, Users, Calendar, FileText, TrendingUp, Truck } from "lucide-react"

export default function AdminPage() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  useEffect(() => {
    // Verificar sesión
    const session = localStorage.getItem("tranix_session")
    if (!session) {
      router.push("/login-sistema")
      return
    }
    try {
      const parsed = JSON.parse(session)
      if (!parsed.loggedIn) {
        router.push("/login-sistema")
        return
      }
      setIsAuthenticated(true)
    } catch {
      router.push("/login-sistema")
    }
  }, [router])

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Cargando...</p>
      </div>
    )
  }

  const stats = [
    { title: "Artículos", value: "156", icon: Package, color: "text-blue-600" },
    { title: "Clientes", value: "48", icon: Users, color: "text-green-600" },
    { title: "Reservas Activas", value: "12", icon: Calendar, color: "text-purple-600" },
    { title: "Facturas Pendientes", value: "8", icon: FileText, color: "text-orange-600" },
    { title: "Ingresos Mes", value: "€15,420", icon: TrendingUp, color: "text-emerald-600" },
    { title: "Entregas Hoy", value: "5", icon: Truck, color: "text-red-600" },
  ]

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <main className="flex-1 p-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600">Bienvenido al sistema de gestión Tranix</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {stats.map((stat, index) => (
            <Card key={index}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">
                  {stat.title}
                </CardTitle>
                <stat.icon className={`h-5 w-5 ${stat.color}`} />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{stat.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Próximas Entregas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Boda García-López</p>
                    <p className="text-sm text-gray-500">15 mesas, 60 sillas</p>
                  </div>
                  <span className="text-sm text-blue-600">Mañana 9:00</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Evento Corporativo IBM</p>
                    <p className="text-sm text-gray-500">Iluminación completa</p>
                  </div>
                  <span className="text-sm text-blue-600">Mañana 14:00</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Cumpleaños Martínez</p>
                    <p className="text-sm text-gray-500">5 mesas, 20 sillas</p>
                  </div>
                  <span className="text-sm text-blue-600">Viernes 11:00</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Actividad Reciente</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <div>
                    <p className="text-sm font-medium">Nueva reserva creada</p>
                    <p className="text-xs text-gray-500">Hace 2 horas</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <div className="h-2 w-2 bg-blue-500 rounded-full"></div>
                  <div>
                    <p className="text-sm font-medium">Factura #F-0045 pagada</p>
                    <p className="text-xs text-gray-500">Hace 4 horas</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <div className="h-2 w-2 bg-purple-500 rounded-full"></div>
                  <div>
                    <p className="text-sm font-medium">Cliente nuevo registrado</p>
                    <p className="text-xs text-gray-500">Ayer</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}

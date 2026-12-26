"use client"
import { logger } from "@/lib/logger"

import type React from "react"

import { Bell, Search, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import Image from "next/image"

export function DashboardHeader() {
  const [searchQuery, setSearchQuery] = useState("")
  const [companyInfo, setCompanyInfo] = useState<{ nombre_empresa?: string; logo_url?: string } | null>(null)
  const router = useRouter()

  useEffect(() => {
    loadCompanyInfo()
  }, [])

  async function loadCompanyInfo() {
    try {
      const result = await getConfiguracionEmpresa()
      if (result.success && result.data) {
        setCompanyInfo(result.data as any)
      }
    } catch (error) {
      console.error("Error al cargar info de empresa:", error)
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      // Implementar lógica de búsqueda global
      logger.log("[v0] Buscando:", searchQuery)
      // Aquí se podría redirigir a una página de resultados o filtrar contenido
    }
  }

  const handleNuevoPedido = () => {
    router.push("/pedidos/nuevo")
  }

  return (
    <header className="bg-white border-b border-gray-200 px-8 py-6 shadow-sm">
      <div className="flex items-center justify-between gap-8">
        <div className="flex items-center gap-6 flex-1">
          {/* Logo y nombre de empresa */}
          <div className="flex items-center gap-4 min-w-[220px]">
            {companyInfo?.logo_url && (
              <div className="relative w-10 h-10 rounded overflow-hidden bg-white border border-gray-200">
                <Image
                  src={companyInfo.logo_url}
                  alt="Logo"
                  fill
                  className="object-contain p-1"
                />
              </div>
            )}
            <span className="font-bold text-xl tracking-tight">
              {companyInfo?.nombre_empresa || "RentPro"}
            </span>
          </div>

          <form onSubmit={handleSearch} className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500 w-4 h-4" />
            <Input
              placeholder="Buscar artículos, pedidos, clientes..."
              className="pl-10 py-2 border-gray-300 focus:border-blue-600 focus:ring-blue-600 rounded-lg shadow-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>
        </div>

        <div className="flex items-center gap-4">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="relative bg-white border-gray-300 shadow-sm">
                <Bell className="w-4 h-4 mr-2" />
                Notificaciones
                <Badge
                  variant="destructive"
                  className="absolute -top-2 -right-2 h-5 w-5 flex items-center justify-center text-xs"
                >
                  3
                </Badge>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuItem>
                <div className="flex flex-col gap-1">
                  <p className="font-medium">Pedido #001 pendiente</p>
                  <p className="text-sm text-gray-500">Cliente: María García - Hace 2 horas</p>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem>
                <div className="flex flex-col gap-1">
                  <p className="font-medium">Artículo con stock bajo</p>
                  <p className="text-sm text-gray-500">Sillas Chiavari - Solo 2 disponibles</p>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem>
                <div className="flex flex-col gap-1">
                  <p className="font-medium">Reserva próxima a vencer</p>
                  <p className="text-sm text-gray-500">Evento mañana - Verificar preparación</p>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg shadow" onClick={handleNuevoPedido}>
            <Plus className="w-4 h-4 mr-2" />
            Nuevo Pedido
          </Button>
        </div>
      </div>
    </header>
  )
}

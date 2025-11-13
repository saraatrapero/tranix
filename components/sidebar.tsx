"use client"

import type React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  LayoutDashboard,
  Package,
  Calendar,
  Users,
  BarChart3,
  Settings,
  ShoppingCart,
  FileText,
  TrendingUp,
  Truck,
  LogOut,
  User,
  Menu,
  ChevronLeft,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useState, useEffect } from "react"
import { getCurrentUserAction, logoutAction } from "@/app/actions/auth-sistema-actions"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import Image from "next/image"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type NavItem = {
  name: string
  href: string
  icon: React.ElementType
  adminOnly?: boolean
  moduleName?: string // Nombre del módulo en la base de datos
}

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard, moduleName: "dashboard" },
  { name: "Artículos", href: "/articulos", icon: Package, moduleName: "articulos" },
  { name: "Reservas", href: "/reservas", icon: Calendar, moduleName: "reservas" },
  { name: "Pedidos", href: "/pedidos", icon: ShoppingCart, moduleName: "pedidos" },
  { name: "Clientes", href: "/clientes", icon: Users, moduleName: "clientes" },
  { name: "Proveedores", href: "/proveedores", icon: Truck, moduleName: "proveedores" },
  { name: "Disponibilidad", href: "/disponibilidad", icon: Calendar, moduleName: "inventario" },
  { name: "Facturación", href: "/facturacion", icon: FileText, moduleName: "facturacion" },
  { name: "Informes", href: "/informes", icon: BarChart3, moduleName: "informes" },
  // { name: "Ventas", href: "/ventas", icon: TrendingUp, moduleName: "ventas" }, // Módulo no existe en BD
  { name: "Gestión de Usuarios", href: "/admin/usuarios", icon: Users, adminOnly: true, moduleName: "admin_usuarios" },
  { name: "Configuración", href: "/configuracion", icon: Settings, moduleName: "configuracion" },
]

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [empresaNombre, setEmpresaNombre] = useState<string>("Tranix")
  const [isExpanded, setIsExpanded] = useState(false)

  useEffect(() => {
    loadUser()
    loadEmpresaConfig()
  }, [])

  const loadEmpresaConfig = async () => {
    const result = await getConfiguracionEmpresa()
    if (result.success && result.data) {
      if (result.data.logo_url) {
        setLogoUrl(result.data.logo_url)
      }
      if (result.data.nombre_empresa) {
        setEmpresaNombre(result.data.nombre_empresa)
      }
    }
  }

  const loadUser = async () => {
    const usuario = await getCurrentUserAction()
    if (usuario) {
      console.log("[Sidebar] Usuario cargado:", usuario)
      setUser(usuario)
    } else {
      console.log("[Sidebar] No hay usuario autenticado")
    }
  }

  const handleSignOut = async () => {
    setIsLoggingOut(true)
    try {
      await logoutAction()
      // Redirigir al login simple desde el cliente
      router.push('/login-simple')
    } catch (error) {
      console.error('[Sidebar] Error al cerrar sesión:', error)
      setIsLoggingOut(false)
    }
  }

  // Filtrar navegación según permisos.
  // Temporal fallback: si `user` es null (p. ej. cookie/BD indisponible),
  // mostramos la navegación completa para que los módulos sean visibles
  // mientras resolvemos la causa raíz del inicio de sesión.
  const filteredNavigation = user
    ? navigation.filter((item) => {
        // Si no tiene moduleName, mostrar siempre (por compatibilidad)
        if (!item.moduleName) return true

        // Verificar si el usuario tiene permiso para ver este módulo
        const moduloPermiso = user?.permisos?.[item.moduleName]
        const tienePermiso = moduloPermiso?.puede_ver || user?.roles?.includes("admin")

        console.log(`[Sidebar] Checking access for "${item.name}":`, {
          moduleName: item.moduleName,
          userRoles: user?.roles,
          moduloPermiso,
          tienePermiso,
        })

        return tienePermiso
      })
    : navigation

  return (
    <aside 
      className={cn(
        "flex-shrink-0 border-r bg-background flex flex-col transition-all duration-300",
        isExpanded ? "w-64" : "w-20"
      )}
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
    >
      {/* Header con logo */}
      <div className="p-3 border-b flex items-center justify-center min-h-[100px]">
        {logoUrl ? (
          <div className={cn(
            "relative transition-all duration-300",
            isExpanded ? "w-32 h-32" : "w-12 h-12"
          )}>
            <Image
              src={logoUrl}
              alt={empresaNombre}
              fill
              className="object-contain"
            />
          </div>
        ) : (
          <div className={cn(
            "flex items-center justify-center font-bold text-primary transition-all duration-300",
            isExpanded ? "text-xl" : "text-lg"
          )}>
            {empresaNombre.substring(0, 2).toUpperCase()}
          </div>
        )}
      </div>
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {filteredNavigation.map((item) => (
          <Link
            key={item.name}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              pathname === item.href 
                ? "bg-primary text-primary-foreground" 
                : "hover:bg-muted text-muted-foreground hover:text-foreground",
            )}
          >
            <item.icon className="h-4 w-4 flex-shrink-0" />
            <span className={cn(
              "transition-opacity duration-300 whitespace-nowrap overflow-hidden",
              isExpanded ? "opacity-100" : "opacity-0 w-0"
            )}>
              {item.name}
            </span>
          </Link>
        ))}
      </nav>
      <div className="p-3 mt-auto border-t">
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="w-full justify-start gap-2 h-auto py-2 px-3">
                <div className="flex items-center gap-3 w-full">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <User className="h-4 w-4 text-primary" />
                  </div>
                  <div className={cn(
                    "flex-1 text-left overflow-hidden transition-opacity duration-300",
                    isExpanded ? "opacity-100" : "opacity-0 w-0"
                  )}>
                    <p className="text-sm font-medium truncate">
                      {user.nombre} {user.apellidos}
                    </p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {user.roles?.join(", ") || "Usuario"}
                    </p>
                  </div>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div>
                  <p className="font-medium">{user.nombre} {user.apellidos}</p>
                  <p className="text-xs text-muted-foreground font-normal">{user.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} disabled={isLoggingOut}>
                <LogOut className="mr-2 h-4 w-4" />
                {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="h-8 w-8 rounded-full bg-muted animate-pulse" />
            <div className="flex-1">
              <div className="h-4 bg-muted rounded animate-pulse mb-1" />
              <div className="h-3 bg-muted rounded animate-pulse w-2/3" />
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}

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
import { getCurrentUser, signOut } from "@/app/actions/auth-actions"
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
}

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Artículos", href: "/articulos", icon: Package },
  { name: "Reservas", href: "/reservas", icon: Calendar },
  { name: "Pedidos", href: "/pedidos", icon: ShoppingCart },
  { name: "Clientes", href: "/clientes", icon: Users },
  { name: "Proveedores", href: "/proveedores", icon: Truck },
  { name: "Disponibilidad", href: "/disponibilidad", icon: Calendar },
  { name: "Facturación", href: "/facturacion", icon: FileText },
  { name: "Informes", href: "/informes", icon: BarChart3 },
  { name: "Ventas", href: "/ventas", icon: TrendingUp },
  { name: "Gestión de Usuarios", href: "/admin/usuarios", icon: Users, adminOnly: true },
  { name: "Configuración", href: "/configuracion", icon: Settings },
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
    const result = await getCurrentUser()
    console.log("[Sidebar] getCurrentUser result:", result)
    if (result.success && result.data) {
      console.log("[Sidebar] Usuario cargado:", { 
        email: result.data.email, 
        role: result.data.role,
        full_name: result.data.full_name 
      })
      setUser(result.data)
    } else {
      console.log("[Sidebar] No se pudo cargar usuario:", result.error)
    }
  }

  const handleSignOut = async () => {
    setIsLoggingOut(true)
    const result = await signOut()
    if (result.success) {
      router.push("/login")
      router.refresh()
    }
    setIsLoggingOut(false)
  }

  // Filtrar navegación según rol
  const filteredNavigation = navigation.filter((item) => {
    if (item.adminOnly) {
      const hasAccess = user?.role === "admin"
      console.log(`[Sidebar] Checking admin access for "${item.name}":`, { 
        userRole: user?.role, 
        hasAccess,
        itemAdminOnly: item.adminOnly 
      })
      return hasAccess
    }
    return true
  })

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
      <div className="p-6 border-b flex items-center justify-center min-h-[200px]">
        {logoUrl ? (
          <div className={cn(
            "relative transition-all duration-300",
            isExpanded ? "w-48 h-48" : "w-36 h-36"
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
            isExpanded ? "text-2xl" : "text-xl"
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
                      {user.full_name || user.email}
                    </p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {user.role || "Usuario"}
                    </p>
                  </div>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div>
                  <p className="font-medium">{user.full_name || "Usuario"}</p>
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

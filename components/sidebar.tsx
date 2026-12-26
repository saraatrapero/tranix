"use client"

import { enlaceAvisoFallo } from "@/lib/aviso-fallo"
import type React from "react"
import { Suspense } from "react"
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
  Truck,
  LogOut,
  Bug,
  User,
  Calculator,
  Shield,
  TrendingDown,
  Wallet,
  AlertTriangle,
  Wrench,
  Route,
  Navigation,
  PhoneCall,
  Megaphone,
  CalendarCheck,
  CalendarRange,
  Factory,
  ClipboardList,
  UserCog,
  ChevronDown,
  Gavel,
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

type NavGrupo = { titulo: string; items: NavItem[] }

// Inicio fuera de los grupos; el resto agrupado por área (cada icono distinto)
const inicio: NavItem = { name: "Hoy", href: "/", icon: LayoutDashboard, moduleName: "dashboard" }

const grupos: NavGrupo[] = [
  {
    titulo: "Comercial",
    items: [
      { name: "Clientes", href: "/clientes", icon: Users, moduleName: "clientes" },
      { name: "Prospección", href: "/prospeccion", icon: Megaphone, moduleName: "clientes" },
      { name: "Licitaciones", href: "/licitaciones", icon: Gavel, moduleName: "clientes" },
      { name: "Reservas", href: "/reservas", icon: CalendarCheck, moduleName: "reservas" },
      { name: "Seguimiento", href: "/seguimiento", icon: PhoneCall, moduleName: "reservas" },
    ],
  },
  {
    titulo: "Operaciones",
    items: [
      { name: "Pedidos", href: "/pedidos", icon: ShoppingCart, moduleName: "pedidos" },
      { name: "Disponibilidad", href: "/disponibilidad", icon: CalendarRange, moduleName: "inventario" },
      { name: "Rutas", href: "/rutas", icon: Route, moduleName: "pedidos" },
      { name: "Flota GPS", href: "/flota", icon: Navigation, moduleName: "pedidos" },
      { name: "Servicios", href: "/servicios", icon: ClipboardList, moduleName: "facturacion" },
      { name: "Incidencias", href: "/incidencias", icon: AlertTriangle, moduleName: "pedidos" },
      { name: "Mantenimiento", href: "/mantenimiento", icon: Wrench, moduleName: "inventario" },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { name: "Facturación", href: "/facturacion", icon: FileText, moduleName: "facturacion" },
      { name: "Cobros", href: "/cobros", icon: Wallet, moduleName: "facturacion" },
      { name: "Contabilidad", href: "/contabilidad", icon: Calculator, moduleName: "contabilidad" },
      { name: "Informes", href: "/informes", icon: BarChart3, moduleName: "informes" },
    ],
  },
  {
    titulo: "Catálogo",
    items: [
      { name: "Artículos", href: "/articulos", icon: Package, moduleName: "articulos" },
      { name: "Proveedores", href: "/proveedores", icon: Factory, moduleName: "proveedores" },
      { name: "Ventas/Baja", href: "/venta-articulos", icon: TrendingDown, moduleName: "articulos" },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { name: "Gestión de Usuarios", href: "/admin/usuarios", icon: UserCog, adminOnly: true, moduleName: "admin_usuarios" },
      { name: "Seguridad", href: "/admin/seguridad", icon: Shield, adminOnly: true, moduleName: "seguridad" },
      { name: "Configuración", href: "/configuracion", icon: Settings, moduleName: "configuracion" },
    ],
  },
]

const CLAVE_GRUPOS = "tranix.menu.gruposPlegados"

// Componente de fallback para el Sidebar durante la carga
function SidebarSkeleton() {
  return (
    <>
      <div className="flex-shrink-0 transition-all duration-300 w-16" />
      <aside className="flex-shrink-0 border-r bg-white dark:bg-gray-950 flex flex-col transition-all duration-300 fixed left-0 top-0 h-full z-50 w-16">
        <div className="p-3 border-b flex items-center justify-center min-h-[100px]">
          <div className="w-10 h-10 bg-muted rounded animate-pulse" />
        </div>
        <nav className="flex-1 px-2 py-4 space-y-1">
          {[...Array(10)].map((_, i) => (
            <div key={i} className="h-10 bg-muted rounded animate-pulse mx-1" />
          ))}
        </nav>
        <div className="p-3 mt-auto border-t">
          <div className="h-12 bg-muted rounded animate-pulse" />
        </div>
      </aside>
    </>
  )
}

function SidebarContent() {
  const pathname = usePathname()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [empresaNombre, setEmpresaNombre] = useState<string>("Tranix")
  const [isHovered, setIsHovered] = useState(false)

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
      setUser(usuario)
    }
  }

  const handleSignOut = async () => {
    setIsLoggingOut(true)
    try {
      await logoutAction()
      // Redirigir al login simple desde el cliente
      router.push("/login")
    } catch (error) {
      console.error("[Sidebar] Error al cerrar sesión:", error)
      setIsLoggingOut(false)
    }
  }

  // Filtrar navegación según permisos
  const roles: string[] = user?.roles || []
  const soloConductor = roles.includes("conductor") && !roles.includes("admin") && roles.every((r) => r === "conductor" || r === "empleado")
  const puedeVer = (item: NavItem) => {
    // El conductor solo ve Servicios
    if (soloConductor) return item.href === "/servicios"
    // Si no tiene moduleName, mostrar siempre (por compatibilidad)
    if (!item.moduleName) return true
    // Verificar si el usuario tiene permiso para ver este módulo
    const moduloPermiso = user?.permisos?.[item.moduleName]
    return Boolean(moduloPermiso?.puede_ver || user?.roles?.includes("admin"))
  }
  const esActivo = (item: NavItem) =>
    item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/")
  const gruposVisibles = grupos
    .map((g) => ({ ...g, items: g.items.filter(puedeVer) }))
    .filter((g) => g.items.length > 0)

  // Grupos plegados (se recuerdan en este navegador); el grupo de la página abierta siempre se ve
  const [plegados, setPlegados] = useState<string[]>([])
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE_GRUPOS) || "[]")
      if (Array.isArray(v)) setPlegados(v.filter((x) => typeof x === "string"))
    } catch {
      /* sin almacenamiento */
    }
  }, [])
  const alternarGrupo = (titulo: string) => {
    setPlegados((p) => {
      const n = p.includes(titulo) ? p.filter((t) => t !== titulo) : [...p, titulo]
      try {
        localStorage.setItem(CLAVE_GRUPOS, JSON.stringify(n))
      } catch {
        /* sin almacenamiento */
      }
      return n
    })
  }

  const enlace = (item: NavItem) => {
    const isActive = esActivo(item)
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors relative",
          isActive ? "bg-primary text-primary-foreground shadow-md" : "hover:bg-muted text-muted-foreground hover:text-foreground",
        )}
        title={!isHovered ? item.name : undefined}
      >
        <item.icon
          className={cn(
            "h-5 w-5 flex-shrink-0 transition-colors",
            isActive ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground",
          )}
        />
        {/* Indicador visual lateral cuando está colapsado y activo */}
        {isActive && !isHovered && <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-1.5 h-8 bg-primary rounded-r-full" />}
        {/* Indicador visual circular detrás del icono cuando está activo */}
        {isActive && <div className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 bg-primary-foreground/20 rounded-full -z-10" />}
        <span className={cn("whitespace-nowrap overflow-hidden transition-all duration-300", isHovered ? "opacity-100 w-auto" : "opacity-0 w-0")}>
          {item.name}
        </span>
      </Link>
    )
  }

  return (
    <>
      {/* Spacer para el contenido principal */}
      <div className={cn(
        "flex-shrink-0 transition-all duration-300",
        isHovered ? "w-64" : "w-16"
      )} />
      <aside
        className={cn(
          "flex-shrink-0 border-r bg-white dark:bg-gray-950 flex flex-col transition-all duration-300 fixed left-0 top-0 h-full z-50",
          isHovered ? "w-64" : "w-16",
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
      {/* Header con logo */}
      <div className="p-3 border-b flex items-center justify-center min-h-[100px]">
        {logoUrl ? (
          <div className={cn("relative transition-all duration-300", isHovered ? "w-32 h-32" : "w-10 h-10")}>
            <Image src={logoUrl || "/placeholder.svg"} alt={empresaNombre} fill className="object-contain" />
          </div>
        ) : (
          <div className="flex items-center justify-center font-bold text-primary text-xl">
            {empresaNombre.substring(0, 2).toUpperCase()}
          </div>
        )}
      </div>
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto overflow-x-hidden">
        {puedeVer(inicio) && enlace(inicio)}
        {gruposVisibles.map((g) => {
          const contieneActivo = g.items.some(esActivo)
          const abierto = !isHovered || contieneActivo || !plegados.includes(g.titulo)
          return (
            <div key={g.titulo} className="pt-2">
              {isHovered ? (
                <button
                  type="button"
                  onClick={() => alternarGrupo(g.titulo)}
                  className="flex w-full items-center justify-between px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
                  aria-expanded={abierto}
                >
                  <span className="whitespace-nowrap">{g.titulo}</span>
                  {!contieneActivo && <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", abierto ? "" : "-rotate-90")} />}
                </button>
              ) : (
                // Barra plegada (iPad): un separador entre bloques
                <div className="mx-2 mb-1 border-t" aria-hidden="true" />
              )}
              {abierto && <div className="space-y-1">{g.items.map(enlace)}</div>}
            </div>
          )
        })}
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
                    "flex-1 text-left overflow-hidden transition-all duration-300",
                    isHovered ? "opacity-100 w-auto" : "opacity-0 w-0"
                  )}>
                    <p className="text-sm font-medium truncate">
                      {user.nombre} {user.apellidos}
                    </p>
                    <p className="text-xs text-muted-foreground capitalize">{user.roles?.join(", ") || "Usuario"}</p>
                  </div>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div>
                  <p className="font-medium">
                    {user.nombre} {user.apellidos}
                  </p>
                  <p className="text-xs text-muted-foreground font-normal">{user.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {user.roles?.includes("admin") && (
                <DropdownMenuItem asChild>
                  <a href={enlaceAvisoFallo({ pantalla: pathname || "/" })} target="_blank" rel="noopener noreferrer">
                    <Bug className="mr-2 h-4 w-4" />
                    Avisar de un fallo
                  </a>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={handleSignOut} disabled={isLoggingOut}>
                <LogOut className="mr-2 h-4 w-4" />
                {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="flex items-center gap-3 px-3 py-2 h-[48px]">
            <div className="h-8 w-8 rounded-full bg-muted animate-pulse flex items-center justify-center flex-shrink-0" />
            <div className={cn(
              "flex-1 text-left overflow-hidden transition-all duration-300",
              isHovered ? "opacity-100 w-auto" : "opacity-0 w-0"
            )}>
              <p className="text-sm font-medium truncate bg-muted rounded animate-pulse mb-1 w-24 h-4" />
              <p className="text-xs text-muted-foreground bg-muted rounded animate-pulse w-16 h-3" />
            </div>
          </div>
        )}
      </div>
    </aside>
    </>
  )
}

// Wrapper con Suspense para usePathname y useRouter
export function Sidebar() {
  return (
    <Suspense fallback={<SidebarSkeleton />}>
      <SidebarContent />
    </Suspense>
  )
}

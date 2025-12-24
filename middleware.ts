import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

// Mapeo de rutas a módulos
const rutaAModulo: Record<string, string> = {
  "/articulos": "articulos",
  "/reservas": "reservas",
  "/pedidos": "pedidos",
  "/clientes": "clientes",
  "/proveedores": "proveedores",
  "/disponibilidad": "inventario",
  "/facturacion": "facturacion",
  "/contabilidad": "contabilidad",
  "/informes": "informes",
  "/configuracion": "configuracion",
  "/admin": "admin_usuarios",
  "/ventas": "ventas",
}

// Obtener módulo desde la ruta
function getModuloFromPath(pathname: string): string | null {
  for (const [ruta, modulo] of Object.entries(rutaAModulo)) {
    if (pathname.startsWith(ruta)) {
      return modulo
    }
  }
  return null
}

// Middleware para autenticación y protección de rutas
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // IMPORTANTE: En producción SIEMPRE requerir autenticación
  // Solo permitir bypass en desarrollo local (localhost)
  const isLocalhost = request.headers.get("host")?.includes("localhost") || false
  const DEVELOPMENT_MODE = process.env.DEVELOPMENT_MODE === "true" && isLocalhost
  const SKIP_AUTH = process.env.SKIP_AUTH === "true" && isLocalhost

  if (DEVELOPMENT_MODE || SKIP_AUTH) {
    console.log("[Middleware] Modo desarrollo LOCAL, permitiendo:", pathname)
    return NextResponse.next()
  }

  // Rutas públicas que no requieren autenticación
  const publicPaths = [
    "/login-simple",
    "/api/setup-admin",
    "/api/albaranes",
    "/facturacion/albaran/firmar",
    "/reservas/presupuesto/firmar",
    "/pedidos/presupuesto/firmar",
  ]
  const isPublicPath = publicPaths.some((path) => pathname.startsWith(path))

  // Si es ruta pública, permitir acceso
  if (isPublicPath) {
    return NextResponse.next()
  }

  // Verificar si hay sesión en cookie
  const sessionCookie = request.cookies.get("user_session")

  if (!sessionCookie) {
    console.log("[Middleware] No hay sesión, redirigiendo a login:", pathname)
    const loginUrl = new URL("/login-simple", request.url)
    loginUrl.protocol = request.nextUrl.protocol
    loginUrl.host = request.nextUrl.host
    return NextResponse.redirect(loginUrl)
  }

  try {
    // Validar que la sesión sea válida
    const sessionData = JSON.parse(sessionCookie.value)

    if (!sessionData.userId || !sessionData.timestamp) {
      console.log("[Middleware] Sesión inválida")
      const loginUrl = new URL("/login-simple", request.url)
      loginUrl.protocol = request.nextUrl.protocol
      loginUrl.host = request.nextUrl.host
      return NextResponse.redirect(loginUrl)
    }

    // Verificar expiración de sesión (7 días)
    const sessionAge = Date.now() - sessionData.timestamp
    const maxAge = 7 * 24 * 60 * 60 * 1000 // 7 días en ms

    if (sessionAge > maxAge) {
      console.log("[Middleware] Sesión expirada")
      const response = NextResponse.redirect(new URL("/login-simple", request.url))
      response.cookies.delete("user_session")
      return response
    }

    // Dashboard siempre accesible para usuarios autenticados
    if (pathname === "/" || pathname === "/dashboard") {
      return NextResponse.next()
    }

    // Verificar permisos por módulo
    const modulo = getModuloFromPath(pathname)
    
    if (modulo) {
      // Si el usuario es admin, permitir todo
      const roles = sessionData.roles || []
      if (roles.includes("admin")) {
        return NextResponse.next()
      }

      // Verificar si tiene permiso para el módulo
      const permisos = sessionData.permisos || {}
      const permisoModulo = permisos[modulo]

      if (!permisoModulo?.puede_ver) {
        console.log(`[Middleware] Usuario sin permiso para módulo '${modulo}', redirigiendo al dashboard`)
        return NextResponse.redirect(new URL("/", request.url))
      }
    }

    // Sesión válida y con permisos
    return NextResponse.next()
  } catch (error) {
    console.error("[Middleware] Error validando sesión:", error)
    const loginUrl = new URL("/login-simple", request.url)
    loginUrl.protocol = request.nextUrl.protocol
    loginUrl.host = request.nextUrl.host
    return NextResponse.redirect(loginUrl)
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

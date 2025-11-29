import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

// Middleware para autenticación y protección de rutas
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const DEVELOPMENT_MODE = process.env.DEVELOPMENT_MODE === "false"
  const SKIP_AUTH = process.env.SKIP_AUTH === "false"

  if (DEVELOPMENT_MODE || SKIP_AUTH) {
    console.log("[Middleware] Modo sin autenticación activo, permitiendo:", pathname)
    return NextResponse.next()
  }

  // Rutas públicas que no requieren autenticación
  const publicPaths = [
    "/login-sistema",
    "/login",
    "/login-simple",
    "/api/login",
    "/api/setup-admin",
    "/api/init-admin", // Inicializar admin
    "/api/get-hash", // Generar hash bcrypt
    "/api/generate-hash", // Generar hash bcrypt
    "/api/test-hash", // Probar hash bcrypt
    "/api/albaranes", // Para firmas de albaranes
    "/facturacion/albaran/firmar", // Firma pública de albaranes
    "/reservas/presupuesto/firmar", // Firma pública de presupuestos de reservas
    "/pedidos/presupuesto/firmar", // Firma pública de presupuestos de pedidos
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
    // Forzar que sea la URL del servidor correcto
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

    // Sesión válida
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

import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

// Middleware para autenticación y protección de rutas
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  
  // Toggle de modo desarrollo vía variable de entorno.
  // Para activar el bypass en desarrollo, añade en tu env: DEVELOPMENT_MODE=true
  // También se acepta NEXT_PUBLIC_DEVELOPMENT_MODE=true por conveniencia local.
  const DEVELOPMENT_MODE = (process.env.DEVELOPMENT_MODE === 'false') || (process.env.NEXT_PUBLIC_DEVELOPMENT_MODE === 'false')

  if (DEVELOPMENT_MODE) {
    console.log("[Middleware] MODO DESARROLLO activo (env), permitiendo:", pathname)
    return NextResponse.next()
  }
  
  // Rutas públicas que no requieren autenticación
  const publicPaths = [
    '/login-sistema',
    '/login',
    '/login-simple',
    '/api/login',
    '/api/setup-admin',
    '/api/init-admin', // Inicializar admin
    '/api/get-hash', // Generar hash bcrypt
    '/api/generate-hash', // Generar hash bcrypt
    '/api/test-hash', // Probar hash bcrypt
    '/api/albaranes', // Para firmas de albaranes
    '/facturacion/albaran/firmar', // Firma pública
  ]
  const isPublicPath = publicPaths.some(path => pathname.startsWith(path))
  
  // Si es ruta pública, permitir acceso
  if (isPublicPath) {
    return NextResponse.next()
  }

  // Verificar si hay sesión en cookie
  const sessionCookie = request.cookies.get("user_session")
  
  if (!sessionCookie) {
    console.log("[Middleware] No hay sesión, redirigiendo a login:", pathname)
    return NextResponse.redirect(new URL('/login-simple', request.url))
  }

  try {
    // Validar que la sesión sea válida
    const sessionData = JSON.parse(sessionCookie.value)
    
    if (!sessionData.userId || !sessionData.timestamp) {
      console.log("[Middleware] Sesión inválida")
      return NextResponse.redirect(new URL('/login-simple', request.url))
    }

    // Verificar expiración de sesión (7 días)
    const sessionAge = Date.now() - sessionData.timestamp
    const maxAge = 7 * 24 * 60 * 60 * 1000 // 7 días en ms
    
    if (sessionAge > maxAge) {
      console.log("[Middleware] Sesión expirada")
      const response = NextResponse.redirect(new URL('/login-simple', request.url))
      response.cookies.delete("user_session")
      return response
    }

    // Sesión válida
    return NextResponse.next()
  } catch (error) {
    console.error("[Middleware] Error validando sesión:", error)
    return NextResponse.redirect(new URL('/login-simple', request.url))
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

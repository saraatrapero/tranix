import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  
  // MODO DESARROLLO: Comentar esta línea cuando quieras activar autenticación
  // TODO: Cambiar a false cuando la autenticación esté lista
  const DEVELOPMENT_MODE = true
  
  if (DEVELOPMENT_MODE) {
    console.log("[Middleware] MODO DESARROLLO activo, permitiendo:", pathname)
    return NextResponse.next()
  }
  
  // Si SKIP_AUTH está activo, permitir todo el acceso (modo desarrollo)
  const skipAuth = process.env.SKIP_AUTH === "true"
  if (skipAuth) {
    console.log("[Middleware] SKIP_AUTH activo, permitiendo:", pathname)
    return NextResponse.next()
  }
  
  // Rutas públicas que no requieren autenticación
  const publicPaths = ['/login', '/login-simple', '/api/login', '/api/setup-admin', '/api/albaranes']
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
  
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

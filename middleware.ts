import { logger } from "@/lib/logger"
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { verifySession } from "@/lib/session"

// ============================================
// HEADERS DE SEGURIDAD
// ============================================

// Solo para probar en la vista previa de Google AI Studio: STUDIO_PREVIEW=true
// (no activar en producción). Permite incrustar la web únicamente desde dominios de Google.
const STUDIO_PREVIEW = process.env.STUDIO_PREVIEW === 'true'

const FRAME_HEADERS: Record<string, string> = STUDIO_PREVIEW
  ? { 'Content-Security-Policy': "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.usercontent.goog https://*.run.app" }
  : { 'X-Frame-Options': 'DENY' }

const SECURITY_HEADERS = {
  ...FRAME_HEADERS,
  'X-Content-Type-Options': 'nosniff',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
}

// ============================================
// RATE LIMITING EN MEMORIA
// ============================================

interface RateLimitEntry {
  count: number
  firstAttempt: number
  blockedUntil?: number
}

const rateLimitStore = new Map<string, RateLimitEntry>()

function checkRateLimit(ip: string, maxAttempts: number = 100, windowMs: number = 60000): boolean {
  const now = Date.now()
  const entry = rateLimitStore.get(ip)

  if (!entry) {
    rateLimitStore.set(ip, { count: 1, firstAttempt: now })
    return true
  }

  if (entry.blockedUntil && now < entry.blockedUntil) {
    return false
  }

  if (now - entry.firstAttempt > windowMs) {
    rateLimitStore.set(ip, { count: 1, firstAttempt: now })
    return true
  }

  entry.count++
  if (entry.count > maxAttempts) {
    entry.blockedUntil = now + 300000 // 5 minutos de bloqueo
    return false
  }

  return true
}

// Mapeo de rutas a módulos
const rutaAModulo: Record<string, string> = {
  "/articulos": "articulos",
  "/reservas": "reservas",
  "/pedidos": "pedidos",
  "/clientes": "clientes",
  "/prospeccion": "clientes",
  "/licitaciones": "clientes",
  "/proveedores": "proveedores",
  "/disponibilidad": "inventario",
  "/facturacion": "facturacion",
  "/contabilidad": "contabilidad",
  "/informes": "informes",
  "/configuracion": "configuracion",
  "/admin/usuarios": "admin_usuarios",
  "/admin/seguridad": "seguridad",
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
  
  // Obtener IP del cliente para rate limiting
  const clientIP = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
                   request.headers.get('x-real-ip') || 
                   'unknown'

  // Rate limiting: bloquear si excede límites
  if (!checkRateLimit(clientIP)) {
    logger.log(`[Middleware] Rate limit excedido para IP: ${clientIP}`)
    return new NextResponse('Demasiadas solicitudes. Intente más tarde.', { 
      status: 429,
      headers: {
        'Retry-After': '300',
        ...SECURITY_HEADERS
      }
    })
  }

  // IMPORTANTE: En producción SIEMPRE requerir autenticación
  // Solo permitir bypass en desarrollo local (localhost)
  const isLocalhost = request.headers.get("host")?.includes("localhost") || false
  const DEVELOPMENT_MODE = process.env.DEVELOPMENT_MODE === "true" && isLocalhost
  const SKIP_AUTH = process.env.SKIP_AUTH === "true" && isLocalhost

  if (DEVELOPMENT_MODE || SKIP_AUTH) {
    logger.log("[Middleware] Modo desarrollo LOCAL, permitiendo:", pathname)
    const response = NextResponse.next()
    // Añadir headers de seguridad incluso en desarrollo
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
      response.headers.set(key, value)
    })
    return response
  }

  // Rutas públicas que no requieren autenticación
  const publicPaths = [
    "/login",
    "/api/auth/login",
    "/api/auth/session",
    "/api/public-config",
    // Rutas que se autentican por sí mismas (CRON_SECRET o sesión de admin)
    "/api/cron/",
    "/api/gps/ingest",
    "/seguimiento-envio",
    "/api/seguimiento-envio",
    "/api/backup",
    "/api/deuda",
    "/facturacion/albaran/firmar",
    "/reservas/presupuesto/firmar",
    "/pedidos/presupuesto/firmar",
    // PDF para leer antes de firmar: exige el código del móvil (lo comprueba la propia ruta)
    "/api/firma-documento/",
  ]
  // Solo lo que necesita la página pública de firma de albaranes (POST foto / send-email)
  const isAlbaranFirmaApi =
    request.method === "POST" && /^\/api\/albaranes\/[^/]+\/(foto|send-email)$/.test(pathname)
  // Llamadas internas servidor->servidor (envío de emails) para descargar el PDF: token secreto del servidor
  const tokenInterno = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  const isPdfInterno =
    request.method === "GET" &&
    !!tokenInterno &&
    request.headers.get("x-internal-token") === tokenInterno &&
    (/^\/api\/(albaranes|facturas)\/[^/]+\/pdf$/.test(pathname) || /^\/api\/(pedidos|reservas)\/[^/]+\/presupuesto$/.test(pathname))
  const isPublicPath = isAlbaranFirmaApi || isPdfInterno || publicPaths.some((path) => pathname.startsWith(path))

  // Si es ruta pública, permitir acceso con headers de seguridad
  if (isPublicPath) {
    const response = NextResponse.next()
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
      response.headers.set(key, value)
    })
    return response
  }

  // Verificar si hay sesión en cookie
  const sessionCookie = request.cookies.get("user_session")

  if (!sessionCookie) {
    logger.log("[Middleware] No hay sesión, redirigiendo a login:", pathname)
    const loginUrl = new URL("/login", request.url)
    loginUrl.protocol = request.nextUrl.protocol
    loginUrl.host = request.nextUrl.host
    return NextResponse.redirect(loginUrl)
  }

  try {
    // Validar que la sesión sea válida
    logger.log("[Middleware] Cookie encontrada, parseando...")
    const sessionData = await verifySession(sessionCookie.value)
    if (!sessionData) {
      logger.log("[Middleware] Firma de sesión inválida")
      const response = NextResponse.redirect(new URL("/login", request.url))
      response.cookies.delete("user_session")
      return response
    }

    if (!sessionData.userId || !sessionData.timestamp) {
      logger.log("[Middleware] Sesión inválida - falta userId o timestamp")
      const loginUrl = new URL("/login", request.url)
      loginUrl.protocol = request.nextUrl.protocol
      loginUrl.host = request.nextUrl.host
      return NextResponse.redirect(loginUrl)
    }

    // Verificar expiración de sesión (7 días)
    const sessionAge = Date.now() - sessionData.timestamp
    const maxAge = 7 * 24 * 60 * 60 * 1000 // 7 días en ms

    if (sessionAge > maxAge) {
      logger.log("[Middleware] Sesión expirada")
      const response = NextResponse.redirect(new URL("/login", request.url))
      response.cookies.delete("user_session")
      return response
    }

    // Perfil conductor: solo Servicios (sus albaranes, cobros y rutas). Todo lo demás vuelve a Servicios.
    const rolesSesion: string[] = sessionData.roles || []
    const soloConductor =
      rolesSesion.includes("conductor") && !rolesSesion.includes("admin") && rolesSesion.every((r) => r === "conductor" || r === "empleado")
    if (soloConductor && !(pathname === "/servicios" || pathname.startsWith("/servicios/") || pathname.startsWith("/api/albaranes/"))) {
      return NextResponse.redirect(new URL("/servicios", request.url))
    }

    // Dashboard siempre accesible para usuarios autenticados
    if (pathname === "/" || pathname === "/dashboard") {
      logger.log("[Middleware] Acceso a dashboard permitido para:", sessionData.username)
      const response = NextResponse.next()
      Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
        response.headers.set(key, value)
      })
      return response
    }

    // Verificar permisos por módulo
    const modulo = getModuloFromPath(pathname)
    
    if (modulo) {
      // Si el usuario es admin, permitir todo
      const roles = sessionData.roles || []
      if (roles.includes("admin")) {
        const response = NextResponse.next()
        Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
          response.headers.set(key, value)
        })
        return response
      }

      // Verificar si tiene permiso para el módulo
      // La cookie no guarda permisos (se leen de la base de datos en cada acción): solo se comprueban si vienen en la sesión
      const permisos = sessionData.permisos
      const permisoModulo = permisos?.[modulo]

      if (permisos && !permisoModulo?.puede_ver) {
        logger.log(`[Middleware] Usuario sin permiso para módulo '${modulo}', redirigiendo al dashboard`)
        return NextResponse.redirect(new URL("/", request.url))
      }
    }

    // Sesión válida y con permisos - añadir headers de seguridad
    const response = NextResponse.next()
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
      response.headers.set(key, value)
    })
    return response
  } catch (error) {
    console.error("[Middleware] Error validando sesión:", error, "- Cookie value:", sessionCookie?.value?.substring(0, 50))
    const loginUrl = new URL("/login", request.url)
    loginUrl.protocol = request.nextUrl.protocol
    loginUrl.host = request.nextUrl.host
    return NextResponse.redirect(loginUrl)
  }
}

export const config = {
  // Sin sesión también: imágenes, manifest, service worker y página sin conexión (app instalable)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

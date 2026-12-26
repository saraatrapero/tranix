import { logger } from "@/lib/logger"
/**
 * MÓDULO DE SEGURIDAD - Tranix
 * Protección contra ataques comunes y utilidades de seguridad
 */

// ============================================
// RATE LIMITING (Limitación de intentos)
// ============================================

interface RateLimitEntry {
  count: number
  firstAttempt: number
  blockedUntil?: number
}

// Almacén en memoria para rate limiting (en producción usar Redis)
const rateLimitStore = new Map<string, RateLimitEntry>()

export interface RateLimitConfig {
  maxAttempts: number      // Máximo de intentos permitidos
  windowMs: number         // Ventana de tiempo en ms
  blockDurationMs: number  // Duración del bloqueo en ms
}

// Configuraciones predefinidas
export const RATE_LIMIT_CONFIGS = {
  login: {
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000,      // 15 minutos
    blockDurationMs: 30 * 60 * 1000 // 30 minutos de bloqueo
  },
  api: {
    maxAttempts: 100,
    windowMs: 60 * 1000,           // 1 minuto
    blockDurationMs: 5 * 60 * 1000  // 5 minutos de bloqueo
  },
  passwordReset: {
    maxAttempts: 3,
    windowMs: 60 * 60 * 1000,      // 1 hora
    blockDurationMs: 60 * 60 * 1000 // 1 hora de bloqueo
  }
}

/**
 * Verificar si una IP/identificador está bloqueado por rate limiting
 */
export function checkRateLimit(
  identifier: string, 
  config: RateLimitConfig = RATE_LIMIT_CONFIGS.api
): { allowed: boolean; remainingAttempts: number; blockedUntil?: Date } {
  const now = Date.now()
  const entry = rateLimitStore.get(identifier)

  // Si no hay entrada, permitir
  if (!entry) {
    rateLimitStore.set(identifier, { count: 1, firstAttempt: now })
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 }
  }

  // Si está bloqueado, verificar si el bloqueo expiró
  if (entry.blockedUntil) {
    if (now < entry.blockedUntil) {
      return { 
        allowed: false, 
        remainingAttempts: 0, 
        blockedUntil: new Date(entry.blockedUntil) 
      }
    }
    // Bloqueo expirado, resetear
    rateLimitStore.set(identifier, { count: 1, firstAttempt: now })
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 }
  }

  // Si la ventana de tiempo expiró, resetear
  if (now - entry.firstAttempt > config.windowMs) {
    rateLimitStore.set(identifier, { count: 1, firstAttempt: now })
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 }
  }

  // Incrementar contador
  entry.count++

  // Si excede el límite, bloquear
  if (entry.count > config.maxAttempts) {
    entry.blockedUntil = now + config.blockDurationMs
    rateLimitStore.set(identifier, entry)
    return { 
      allowed: false, 
      remainingAttempts: 0, 
      blockedUntil: new Date(entry.blockedUntil) 
    }
  }

  rateLimitStore.set(identifier, entry)
  return { allowed: true, remainingAttempts: config.maxAttempts - entry.count }
}

/**
 * Limpiar entrada de rate limiting (después de login exitoso)
 */
export function clearRateLimit(identifier: string): void {
  rateLimitStore.delete(identifier)
}

// Limpiar entradas antiguas periódicamente (cada hora)
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    const maxAge = 24 * 60 * 60 * 1000 // 24 horas

    for (const [key, entry] of rateLimitStore.entries()) {
      if (now - entry.firstAttempt > maxAge) {
        rateLimitStore.delete(key)
      }
    }
  }, 60 * 60 * 1000) // Cada hora
}

// ============================================
// SANITIZACIÓN DE INPUTS
// ============================================

/**
 * Sanitizar string para prevenir XSS
 */
export function sanitizeString(input: string): string {
  if (typeof input !== 'string') return ''
  
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .trim()
}

/**
 * Sanitizar objeto recursivamente
 */
export function sanitizeObject<T extends Record<string, any>>(obj: T): T {
  const sanitized: Record<string, any> = {}
  
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeString(value)
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map(item => 
        typeof item === 'string' ? sanitizeString(item) : 
        typeof item === 'object' && item !== null ? sanitizeObject(item) : item
      )
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeObject(value)
    } else {
      sanitized[key] = value
    }
  }
  
  return sanitized as T
}

/**
 * Validar y sanitizar email
 */
export function sanitizeEmail(email: string): string | null {
  if (typeof email !== 'string') return null
  
  const trimmed = email.trim().toLowerCase()
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  
  if (!emailRegex.test(trimmed)) return null
  if (trimmed.length > 254) return null
  
  return trimmed
}

/**
 * Validar y sanitizar username
 */
export function sanitizeUsername(username: string): string | null {
  if (typeof username !== 'string') return null
  
  const trimmed = username.trim().toLowerCase()
  // Solo permitir letras, números, guiones y guiones bajos
  const usernameRegex = /^[a-z0-9_-]{3,30}$/
  
  if (!usernameRegex.test(trimmed)) return null
  
  return trimmed
}

// ============================================
// VALIDACIÓN DE CONTRASEÑAS
// ============================================

export interface PasswordStrength {
  score: number       // 0-4
  feedback: string[]
  isStrong: boolean
}

/**
 * Evaluar fortaleza de contraseña
 */
export function evaluatePasswordStrength(password: string): PasswordStrength {
  const feedback: string[] = []
  let score = 0

  if (password.length >= 8) score++
  else feedback.push('Debe tener al menos 8 caracteres')

  if (password.length >= 12) score++

  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++
  else feedback.push('Debe incluir mayúsculas y minúsculas')

  if (/\d/.test(password)) score++
  else feedback.push('Debe incluir al menos un número')

  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++
  else feedback.push('Recomendado: incluir caracteres especiales')

  // Penalizar patrones comunes
  const commonPatterns = ['123456', 'password', 'qwerty', 'admin', '111111']
  if (commonPatterns.some(p => password.toLowerCase().includes(p))) {
    score = Math.max(0, score - 2)
    feedback.push('Evita patrones comunes')
  }

  return {
    score: Math.min(4, score),
    feedback,
    isStrong: score >= 3
  }
}

// ============================================
// HEADERS DE SEGURIDAD
// ============================================

export const SECURITY_HEADERS = {
  // Prevenir clickjacking
  'X-Frame-Options': 'DENY',
  // Prevenir MIME sniffing
  'X-Content-Type-Options': 'nosniff',
  // XSS Protection (navegadores legacy)
  'X-XSS-Protection': '1; mode=block',
  // Referrer Policy
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Permissions Policy
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  // HSTS (solo HTTPS)
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
}

/**
 * Content Security Policy
 */
export function getCSPHeader(nonce?: string): string {
  const policies = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://vercel.live https://*.vercel.app${nonce ? ` 'nonce-${nonce}'` : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.supabase.co https://via.placeholder.com https://*.tile.openstreetmap.org",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vercel.live",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ]
  
  return policies.join('; ')
}

// ============================================
// TOKENS SEGUROS
// ============================================

/**
 * Generar token aleatorio seguro
 */
export function generateSecureToken(length: number = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let result = ''
  
  // Usar crypto si está disponible
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const array = new Uint8Array(length)
    crypto.getRandomValues(array)
    for (let i = 0; i < length; i++) {
      result += chars[array[i] % chars.length]
    }
  } else {
    // Fallback menos seguro
    for (let i = 0; i < length; i++) {
      result += chars[Math.floor(Math.random() * chars.length)]
    }
  }
  
  return result
}

/**
 * Generar nonce para CSP
 */
export function generateNonce(): string {
  return generateSecureToken(16)
}

// ============================================
// LOGGING DE SEGURIDAD
// ============================================

export interface SecurityEvent {
  type: 'login_attempt' | 'login_success' | 'login_failure' | 'rate_limit' | 'suspicious_activity' | 'password_change'
  ip?: string
  userId?: string
  username?: string
  details?: string
  timestamp: Date
}

const securityLog: SecurityEvent[] = []
const MAX_LOG_SIZE = 10000

/**
 * Registrar evento de seguridad
 */
export function logSecurityEvent(event: Omit<SecurityEvent, 'timestamp'>): void {
  const fullEvent: SecurityEvent = {
    ...event,
    timestamp: new Date()
  }
  
  securityLog.push(fullEvent)
  
  // Mantener tamaño del log
  if (securityLog.length > MAX_LOG_SIZE) {
    securityLog.shift()
  }
  
  // Log en consola para monitoreo
  logger.log(`[SECURITY] ${event.type}:`, {
    ip: event.ip,
    userId: event.userId,
    username: event.username,
    details: event.details
  })
}

/**
 * Obtener eventos de seguridad recientes
 */
export function getSecurityEvents(limit: number = 100): SecurityEvent[] {
  return securityLog.slice(-limit)
}

/**
 * Detectar actividad sospechosa
 */
export function detectSuspiciousActivity(ip: string): boolean {
  const recentEvents = securityLog.filter(e => 
    e.ip === ip && 
    e.type === 'login_failure' &&
    Date.now() - e.timestamp.getTime() < 60 * 60 * 1000 // Última hora
  )
  
  return recentEvents.length >= 10
}

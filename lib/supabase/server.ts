import { createServerClient as createSupabaseServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"

/**
 * Server-side Supabase client utilities.
 * 
 * IMPORTANTE: Todos los clientes usan la misma storageKey ('sb-auth-token')
 * para evitar múltiples instancias de GoTrueClient y prevenir el warning:
 * "Multiple GoTrueClient instances detected in the same browser context"
 * 
 * Usa globalThis para mantener singletons verdaderos que persisten
 * entre hot-reloads en desarrollo y entre requests en producción.
 */

// Usar globalThis para singletons verdaderos que persisten entre módulos
const globalForSupabase = globalThis as unknown as {
  serverClientInstance?: ReturnType<typeof createSupabaseServerClient>
  authClientInstance?: ReturnType<typeof createSupabaseServerClient>
  generalClientInstance?: ReturnType<typeof createSupabaseServerClient>
  adminClient?: ReturnType<typeof createSupabaseClient>
}

export function shouldUseSupabase(): boolean {
  return process.env.NEXT_PUBLIC_USE_SUPABASE_TABLES === "true"
}

export function isTableNotFoundError(error: any): boolean {
  return error?.code === "42P01" || error?.message?.includes("does not exist")
}

export function markTablesAsNonExistent(): void {
  // This is a no-op function for compatibility
  // In a real implementation, you might want to cache this information
}

export function createServerClient() {
  if (!shouldUseSupabase()) {
    return null
  }

  // Reutilizar instancia existente guardada en globalThis
  if (globalForSupabase.serverClientInstance) {
    return globalForSupabase.serverClientInstance
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[v0] Supabase environment variables not configured")
    return null
  }

  globalForSupabase.serverClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      async getAll() {
        const cookieStore = await cookies()
        return cookieStore.getAll()
      },
      async setAll(cookiesToSet) {
        try {
          const cookieStore = await cookies()
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // The "setAll" method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
    auth: {
      storageKey: 'sb-auth-token', // Usar una clave única consistente
      flowType: 'pkce',
    },
  })

  return globalForSupabase.serverClientInstance
}

// Función específica para autenticación - siempre usa Supabase sin importar NEXT_PUBLIC_USE_SUPABASE_TABLES
export function createAuthClient() {
  // Reutilizar instancia existente guardada en globalThis
  if (globalForSupabase.authClientInstance) {
    return globalForSupabase.authClientInstance
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[Auth] Supabase environment variables not configured")
    return null
  }

  globalForSupabase.authClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      async getAll() {
        const cookieStore = await cookies()
        return cookieStore.getAll()
      },
      async setAll(cookiesToSet) {
        try {
          const cookieStore = await cookies()
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // The "setAll" method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
    auth: {
      storageKey: 'sb-auth-token', // Usar una clave única consistente
      flowType: 'pkce',
    },
  })

  return globalForSupabase.authClientInstance
}

export async function createClient() {
  // Reutilizar instancia existente guardada en globalThis
  if (globalForSupabase.generalClientInstance) {
    return globalForSupabase.generalClientInstance
  }

  const cookieStore = await cookies()

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables not configured")
  }

  globalForSupabase.generalClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // The "setAll" method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
    auth: {
      storageKey: 'sb-auth-token', // Usar una clave única consistente
      flowType: 'pkce',
    },
  })

  return globalForSupabase.generalClientInstance
}

export function createAdminClient() {
  // Return existing client guardado en globalThis
  if (globalForSupabase.adminClient) {
    return globalForSupabase.adminClient
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    // Dev-friendly: don't throw here. Callers already check for a null client
    // and return `{ success: false, error: 'Supabase no configurado' }`.
    console.warn("[createAdminClient] Missing credentials:", {
      hasUrl: !!supabaseUrl,
      hasServiceKey: !!supabaseServiceRoleKey,
    })
    return null
  }

  // Validar formato de URL
  try {
    const url = new URL(supabaseUrl)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      console.error('[createAdminClient] URL debe usar protocolo HTTP/HTTPS:', supabaseUrl)
      return null
    }
    if (!url.hostname.includes('supabase') && process.env.NODE_ENV === 'production') {
      console.warn('[createAdminClient] URL no parece ser de Supabase:', url.hostname)
    }
  } catch (urlError) {
    console.error('[createAdminClient] URL inválida:', supabaseUrl, urlError)
    return null
  }

  // Validar longitud de service key (JWT típicamente > 50 caracteres)
  const MIN_SERVICE_KEY_LENGTH = 50
  if (supabaseServiceRoleKey.length < MIN_SERVICE_KEY_LENGTH) {
    console.error('[createAdminClient] Service role key parece demasiado corta (¿configuración incorrecta?):', supabaseServiceRoleKey.length, 'caracteres')
    return null
  }

  console.log("[createAdminClient] Creating admin client with URL:", supabaseUrl.substring(0, 30) + "...")

  try {
    // Create admin client with service role key to bypass RLS
    globalForSupabase.adminClient = createSupabaseClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        storage: undefined, // Desactivar storage para admin client (no necesita auth state)
      },
      // Agregar configuración para timeouts más cortos
      global: {
        headers: {
          'x-client-info': 'tranix-admin-client',
        },
        fetch: (url, options = {}) => {
          // Agregar timeout a todas las requests (10 segundos)
          const controller = new AbortController()
          const timeoutId = setTimeout(() => controller.abort(), 10000)
          
          // Combinar con signal existente si hay uno
          const signal = options.signal 
            ? AbortSignal.any ? AbortSignal.any([controller.signal, options.signal]) : controller.signal
            : controller.signal
          
          return fetch(url, {
            ...options,
            signal,
          }).finally(() => clearTimeout(timeoutId))
        },
      },
    })

    return globalForSupabase.adminClient
  } catch (error) {
    console.error("[createAdminClient] Error creating client:", error)
    return null
  }
}

/**
 * Resetea todos los singletons de clientes Supabase.
 * Útil en desarrollo o testing cuando necesitas crear clientes frescos.
 * NO es necesario llamar esto en producción - Next.js maneja el lifecycle.
 */
export function resetSupabaseClients(): void {
  globalForSupabase.serverClientInstance = undefined
  globalForSupabase.authClientInstance = undefined
  globalForSupabase.generalClientInstance = undefined
  globalForSupabase.adminClient = undefined
}

/**
 * Verifica si una tabla existe en Supabase
 * @param tableName Nombre de la tabla a verificar
 * @returns Promise con el resultado de la verificación
 */
export async function verificarTabla(tableName: string): Promise<{
  exists: boolean
  error?: string
}> {
  console.log(`[verificarTabla] Verificando existencia de tabla: ${tableName}`)
  
  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { exists: false, error: 'Cliente Supabase no disponible' }
    }

    // Intentar hacer una query simple a la tabla
    const { error } = await supabase
      .from(tableName)
      .select('id')
      .limit(1)

    if (error) {
      // Verificar si el error es por tabla no encontrada
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        console.log(`[verificarTabla] Tabla ${tableName} no existe`)
        return { exists: false, error: error.message }
      }
      
      // Otro tipo de error (podría ser permisos, etc.)
      console.warn(`[verificarTabla] Error verificando tabla ${tableName}:`, error.message)
      return { exists: false, error: error.message }
    }

    console.log(`[verificarTabla] Tabla ${tableName} existe`)
    return { exists: true }
  } catch (error: any) {
    console.error(`[verificarTabla] Error inesperado verificando tabla ${tableName}:`, error)
    return { exists: false, error: error?.message || 'Error desconocido' }
  }
}


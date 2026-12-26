import { logger } from "@/lib/logger"
import { createServerClient as createSupabaseServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js"
import { instrumentarCliente } from "@/lib/registro-actividad"

/** Cliente sin esquema tipado: evita que las consultas resuelvan a `never`. */
export type AnySupabaseClient = SupabaseClient<any, "public", any>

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
  serverClientInstance?: AnySupabaseClient
  authClientInstance?: AnySupabaseClient
  generalClientInstance?: AnySupabaseClient
  adminClient?: AnySupabaseClient
}

function getEnv(key: string): string | undefined {
  const env = process.env
  return env[key]
}

export function shouldUseSupabase(): boolean {
  const val = getEnv("NEXT_PUBLIC_USE_SUPABASE_TABLES")
  if (val === undefined || val === "") return true
  return val.trim().toLowerCase() === "true"
}

export function isTableNotFoundError(error: any): boolean {
  return error?.code === "42P01" || error?.message?.includes("does not exist")
}

export function markTablesAsNonExistent(): void {
  // This is a no-op function for compatibility
  // In a real implementation, you might want to cache this information
}

export function createServerClient(): AnySupabaseClient | null {
  if (!shouldUseSupabase()) {
    return null
  }

  // SEGURIDAD: las acciones de servidor acceden a datos con la clave de servicio
  // (la app ya valida la sesión propia). Así las tablas pueden tener RLS cerrado
  // para la clave pública (anon) sin romper la aplicación.
  const adminClient = createAdminClient()
  if (adminClient) {
    return adminClient
  }

  // Reutilizar instancia existente guardada en globalThis
  if (globalForSupabase.serverClientInstance) {
    return globalForSupabase.serverClientInstance
  }

  const supabaseUrl = (getEnv("NEXT_PUBLIC_SUPABASE_URL") || getEnv("SUPABASE_URL") || "").trim().replace(/\/+$/, "")

  const supabaseAnonKey = (getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") || getEnv("SUPABASE_ANON_KEY") || "").trim()

  if (!supabaseUrl || !supabaseAnonKey) {
    logger.warn("[v0] Supabase environment variables not configured")
    return null
  }

  globalForSupabase.serverClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      async getAll() {
        const cookieStore = await cookies()
        return cookieStore.getAll()
      },
      async setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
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
export function createAuthClient(): AnySupabaseClient | null {
  // Reutilizar instancia existente guardada en globalThis
  if (globalForSupabase.authClientInstance) {
    return globalForSupabase.authClientInstance
  }

  const supabaseUrl = (getEnv("NEXT_PUBLIC_SUPABASE_URL") || getEnv("SUPABASE_URL") || "").trim().replace(/\/+$/, "")
  const supabaseAnonKey = (getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") || getEnv("SUPABASE_ANON_KEY") || "").trim()

  if (!supabaseUrl || !supabaseAnonKey) {
    logger.warn("[Auth] Supabase environment variables not configured")
    return null
  }

  globalForSupabase.authClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      async getAll() {
        const cookieStore = await cookies()
        return cookieStore.getAll()
      },
      async setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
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

export async function createClient(): Promise<AnySupabaseClient | null> {
  // Reutilizar instancia existente guardada en globalThis
  if (globalForSupabase.generalClientInstance) {
    return globalForSupabase.generalClientInstance
  }

  const cookieStore = await cookies()

  const supabaseUrl = (getEnv("NEXT_PUBLIC_SUPABASE_URL") || getEnv("SUPABASE_URL") || "").trim().replace(/\/+$/, "")

  const supabaseAnonKey = (getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") || getEnv("SUPABASE_ANON_KEY") || "").trim()

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables not configured")
  }

  globalForSupabase.generalClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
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

export function createAdminClient(): AnySupabaseClient | null {
  // Return existing client guardado en globalThis
  if (globalForSupabase.adminClient) {
    return globalForSupabase.adminClient
  }

  const supabaseUrl = (getEnv("NEXT_PUBLIC_SUPABASE_URL") || getEnv("SUPABASE_URL") || "").trim().replace(/\/+$/, "")
  const supabaseServiceRoleKey = (getEnv("SUPABASE_SERVICE_ROLE_KEY") || "").trim()

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    // Dev-friendly: don't throw here. Callers already check for a null client
    // and return `{ success: false, error: 'Supabase no configurado' }`.
    logger.warn("[createAdminClient] Missing credentials:", {
      hasUrl: !!supabaseUrl,
      hasServiceKey: !!supabaseServiceRoleKey,
    })
    return null
  }

  try {
    // Create admin client with service role key to bypass RLS
    const clienteAdmin = createSupabaseClient(supabaseUrl, supabaseServiceRoleKey, {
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
      },
    })

    // Registro de actividad: cada insert/update/delete queda anotado (quién, cuándo, qué)
    globalForSupabase.adminClient = instrumentarCliente(clienteAdmin) as AnySupabaseClient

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

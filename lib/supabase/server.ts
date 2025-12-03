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
 * Los singletons se mantienen en memoria durante el ciclo de vida del servidor
 * y se comparten entre requests en el mismo proceso Node.js.
 */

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

// Singleton para el server client
let serverClientInstance: ReturnType<typeof createSupabaseServerClient> | null = null

export function createServerClient() {
  if (!shouldUseSupabase()) {
    return null
  }

  // Reutilizar instancia existente en el mismo request context
  if (serverClientInstance) {
    return serverClientInstance
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[v0] Supabase environment variables not configured")
    return null
  }

  serverClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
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

  return serverClientInstance
}

// Singleton para el auth client
let authClientInstance: ReturnType<typeof createSupabaseServerClient> | null = null

// Función específica para autenticación - siempre usa Supabase sin importar NEXT_PUBLIC_USE_SUPABASE_TABLES
export function createAuthClient() {
  // Reutilizar instancia existente en el mismo request context
  if (authClientInstance) {
    return authClientInstance
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[Auth] Supabase environment variables not configured")
    return null
  }

  authClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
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

  return authClientInstance
}

// Singleton para el general client
let generalClientInstance: ReturnType<typeof createSupabaseServerClient> | null = null

export async function createClient() {
  // Reutilizar instancia existente en el mismo request context
  if (generalClientInstance) {
    return generalClientInstance
  }

  const cookieStore = await cookies()

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables not configured")
  }

  generalClientInstance = createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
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

  return generalClientInstance
}

let adminClient: ReturnType<typeof createSupabaseClient> | null = null

export function createAdminClient() {
  // Return existing client if already created
  if (adminClient) {
    return adminClient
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

  console.log("[createAdminClient] Creating admin client with URL:", supabaseUrl.substring(0, 30) + "...")

  try {
    // Create admin client with service role key to bypass RLS
    adminClient = createSupabaseClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        storageKey: 'sb-auth-token', // Usar la misma clave para evitar múltiples instancias
      },
      // Agregar configuración para timeouts más cortos
      global: {
        headers: {
          'x-client-info': 'tranix-admin-client',
        },
      },
    })

    return adminClient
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
  serverClientInstance = null
  authClientInstance = null
  generalClientInstance = null
  adminClient = null
}

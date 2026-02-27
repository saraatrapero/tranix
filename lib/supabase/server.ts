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

// Admin client singleton (no depende de cookies, es seguro cachear)
const globalForSupabase = globalThis as unknown as {
  adminClient?: ReturnType<typeof createSupabaseClient>
}

export function shouldUseSupabase(): boolean {
  // Siempre usar Supabase si las variables de entorno están configuradas
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY
  return !!(supabaseUrl && supabaseKey)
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

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[v0] Supabase environment variables not configured")
    return null
  }

  // Crear un nuevo cliente por cada request (cookies cambian entre requests)
  return createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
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
  })
}

// Función específica para autenticación - siempre usa Supabase sin importar shouldUseSupabase
export function createAuthClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[Auth] Supabase environment variables not configured")
    return null
  }

  // Crear un nuevo cliente por cada request (cookies cambian entre requests)
  return createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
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
  })
}

export async function createClient() {
  const cookieStore = await cookies()

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables not configured")
  }

  // Crear un nuevo cliente por cada request (cookies cambian entre requests)
  return createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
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
  })
}

export function createAdminClient() {
  // Return existing client guardado en globalThis
  if (globalForSupabase.adminClient) {
    console.log("[v0] createAdminClient: returning cached client")
    return globalForSupabase.adminClient
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  console.log("[v0] createAdminClient: hasUrl:", !!supabaseUrl, "hasServiceKey:", !!supabaseServiceRoleKey)

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    // Dev-friendly: don't throw here. Callers already check for a null client
    // and return `{ success: false, error: 'Supabase no configurado' }`.
    console.warn("[createAdminClient] Missing credentials:", {
      hasUrl: !!supabaseUrl,
      hasServiceKey: !!supabaseServiceRoleKey,
    })
    return null
  }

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
      },
    })

    return globalForSupabase.adminClient
  } catch (error) {
    console.error("[createAdminClient] Error creating client:", error)
    return null
  }
}

/**
 * Resetea el singleton del admin client.
 * Útil en desarrollo o testing.
 */
export function resetSupabaseClients(): void {
  globalForSupabase.adminClient = undefined
}

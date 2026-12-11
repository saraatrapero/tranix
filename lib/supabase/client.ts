import { createBrowserClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Browser-side Supabase client with singleton pattern.
 * 
 * IMPORTANTE: Usa la misma storageKey ('sb-auth-token') que los clientes del servidor
 * para evitar múltiples instancias de GoTrueClient y prevenir el warning:
 * "Multiple GoTrueClient instances detected in the same browser context"
 * 
 * Este singleton usa un shared init promise almacenado en window para evitar
 * race conditions cuando múltiples chunks intentan crear el cliente al mismo tiempo.
 * Los llamadores deben hacer `await createClient()`.
 */

let client: SupabaseClient<any, "public", any> | null = null

export async function createClient() {
  if (client) return client

  if (typeof window !== "undefined") {
    const w = window as any
    // If another chunk already created the client, reuse it
    if (w.__SUPABASE_CLIENT__) {
      client = w.__SUPABASE_CLIENT__
      return client
    }

    // If initialization is in progress in another chunk, wait for it
    if (w.__SUPABASE_CLIENT_INIT_PROMISE__) {
      await w.__SUPABASE_CLIENT_INIT_PROMISE__
      client = w.__SUPABASE_CLIENT__
      return client
    }
  }

  let supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "")
  let supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim()

  if ((!supabaseUrl || !supabaseAnonKey) && typeof window !== "undefined") {
    try {
      const res = await fetch("/api/public-config", { cache: "no-store" })
      if (res.ok) {
        const cfg = await res.json()
        supabaseUrl = supabaseUrl || (cfg.supabaseUrl || "").trim().replace(/\/+$/, "")
        supabaseAnonKey = supabaseAnonKey || (cfg.supabaseAnonKey || "").trim()
      }
    } catch {
      // ignore and throw standard error below if still missing
    }
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("[Supabase Client] ❌ Variables de entorno no configuradas")
    throw new Error("Supabase environment variables not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY")
  }

  // Create and store an init promise on window so concurrent chunks await the same initialization
  if (typeof window !== "undefined") {
    const w = window as any
    w.__SUPABASE_CLIENT_INIT_PROMISE__ = (async () => {
      client = createBrowserClient(supabaseUrl!, supabaseAnonKey!, {
        auth: {
          storageKey: 'sb-auth-token', // Usar clave consistente con server
          flowType: 'pkce',
        },
      })
      w.__SUPABASE_CLIENT__ = client
      return client
    })()

    try {
      await w.__SUPABASE_CLIENT_INIT_PROMISE__
    } finally {
      // Leave the client on window, remove the init promise
      delete w.__SUPABASE_CLIENT_INIT_PROMISE__
    }

    return client!
  }

  // Fallback for non-window environments (shouldn't be used in browser)
  client = createBrowserClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storageKey: 'sb-auth-token', // Usar clave consistente con server
      flowType: 'pkce',
    },
  })
  return client
}

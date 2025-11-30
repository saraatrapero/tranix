import { createBrowserClient } from "@supabase/ssr"

// Async singleton with a shared init promise stored on window to avoid
// race conditions when multiple chunks try to create the client at the
// same time. Callers should `await createClient()`.

let client: ReturnType<typeof createBrowserClient> | null = null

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

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("[Supabase Client] ❌ Variables de entorno no configuradas")
    throw new Error("Supabase environment variables not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY")
  }

  // Create and store an init promise on window so concurrent chunks await the same initialization
  if (typeof window !== "undefined") {
    const w = window as any
    w.__SUPABASE_CLIENT_INIT_PROMISE__ = (async () => {
      client = createBrowserClient(supabaseUrl, supabaseAnonKey)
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
  client = createBrowserClient(supabaseUrl, supabaseAnonKey)
  return client
}

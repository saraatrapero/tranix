import { createBrowserClient } from "@supabase/ssr"

// Try to keep a single client instance across module boundaries and bundles.
// Some bundlers/next chunks can duplicate module scope which causes multiple
// Supabase/GoTrue clients to be created and trigger the runtime warning.

let client: ReturnType<typeof createBrowserClient> | null = null

export function createClient() {
  // If already initialized in this module, return it
  if (client) return client

  // If running in the browser, check for a global instance attached to window
  if (typeof window !== "undefined") {
    const w = window as any
    if (w.__SUPABASE_CLIENT__) {
      client = w.__SUPABASE_CLIENT__
      return client
    }
  }

  // En el navegador solo están disponibles las variables NEXT_PUBLIC_*
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("[Supabase Client] ❌ Variables de entorno no configuradas")
    throw new Error("Supabase environment variables not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY")
  }

  client = createBrowserClient(supabaseUrl, supabaseAnonKey)

  // Store on window to avoid duplicate clients across bundles
  if (typeof window !== "undefined") {
    ;(window as any).__SUPABASE_CLIENT__ = client
  }

  return client
}

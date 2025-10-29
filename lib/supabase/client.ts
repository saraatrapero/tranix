import { createBrowserClient } from "@supabase/ssr"

let client: ReturnType<typeof createBrowserClient> | null = null

export function createClient() {
  if (client) {
    return client
  }

  // En el navegador solo están disponibles las variables NEXT_PUBLIC_*
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  console.log("[Supabase Client] Configuración:", {
    hasUrl: !!supabaseUrl,
    hasKey: !!supabaseAnonKey,
    url: supabaseUrl?.substring(0, 30) + "..." || "NO ENCONTRADA",
  })

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("[Supabase Client] ❌ Variables de entorno no configuradas")
    console.error("[Supabase Client] Asegúrate de que existan:")
    console.error("  - NEXT_PUBLIC_SUPABASE_URL")
    console.error("  - NEXT_PUBLIC_SUPABASE_ANON_KEY")
    throw new Error("Supabase environment variables not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY")
  }

  console.log("[Supabase Client] ✓ Creando cliente de Supabase")
  client = createBrowserClient(supabaseUrl, supabaseAnonKey)
  return client
}

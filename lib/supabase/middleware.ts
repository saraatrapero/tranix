import { createServerClient as createSupabaseServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

// Middleware helper to refresh Supabase session using cookies from the request
export async function updateSession(request: NextRequest) {
  // Create a response we can mutate (set cookies on) and return later
  let supabaseResponse = NextResponse.next()

  // Create Supabase server client wired to the middleware cookie store
  const supabase = createSupabaseServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // Read cookies from the incoming request
        getAll() {
          return request.cookies.getAll()
        },
        // When Supabase wants to set cookies, apply them to the response
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            // Do not attempt to mutate the incoming request cookies (read-only)
            supabaseResponse.cookies.set(name, value, options)
          })
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // If not authenticated and not on an auth page, redirect to login
  if (!user && !request.nextUrl.pathname.startsWith("/login") && !request.nextUrl.pathname.startsWith("/auth")) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    return NextResponse.redirect(url)
  }

  // If already authenticated and visiting login, redirect to app root
  if (user && request.nextUrl.pathname.startsWith("/login")) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

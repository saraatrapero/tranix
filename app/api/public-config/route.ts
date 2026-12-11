import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function GET() {
  const env = process.env
  const supabaseUrl = (env["NEXT_PUBLIC_SUPABASE_URL"] || env["SUPABASE_URL"] || "").trim().replace(/\/+$/, "")
  const supabaseAnonKey = (env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] || env["SUPABASE_ANON_KEY"] || "").trim()
  const rawUseSupabase = env["NEXT_PUBLIC_USE_SUPABASE_TABLES"]
  const useSupabase = !rawUseSupabase || rawUseSupabase.trim().toLowerCase() === "true"

  return NextResponse.json(
    { supabaseUrl, supabaseAnonKey, useSupabase },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  )
}

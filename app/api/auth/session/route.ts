import { NextRequest, NextResponse } from "next/server"
import { verifySession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const token = request.cookies.get("user_session")?.value
  const session = await verifySession(token)
  return NextResponse.json(
    { authenticated: Boolean(session?.userId) },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  )
}

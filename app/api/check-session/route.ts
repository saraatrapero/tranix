import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const sessionCookie = request.cookies.get("user_session")
  
  const diagnostics = {
    hasCookie: !!sessionCookie,
    cookieValue: sessionCookie?.value ? "presente" : "ausente",
    sessionData: null as any,
    isValid: false,
    error: null as string | null,
    allCookies: request.cookies.getAll().map(c => c.name),
  }

  if (sessionCookie?.value) {
    try {
      const sessionData = JSON.parse(sessionCookie.value)
      diagnostics.sessionData = {
        userId: sessionData.userId,
        username: sessionData.username,
        roles: sessionData.roles,
        timestamp: sessionData.timestamp,
        age: sessionData.timestamp ? `${Math.round((Date.now() - sessionData.timestamp) / 1000 / 60)} minutos` : "desconocido"
      }
      diagnostics.isValid = !!(sessionData.userId && sessionData.timestamp)
    } catch (e) {
      diagnostics.error = "Error parseando cookie: " + String(e)
    }
  }

  return NextResponse.json(diagnostics, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    }
  })
}

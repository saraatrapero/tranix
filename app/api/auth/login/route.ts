import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextRequest, NextResponse } from "next/server"
import { loginSimple } from "@/app/actions/auth-simple-actions"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const username = typeof body?.username === "string" ? body.username : ""
    const password = typeof body?.password === "string" ? body.password : ""

    const result = await loginSimple(username, password)
    return NextResponse.json(result, { status: result.success ? 200 : 401 })
  } catch (error) {
    registrarErrorServidor("[API /api/auth/login] Error:", error)
    return NextResponse.json(
      { success: false, error: "Error al iniciar sesión." },
      { status: 500 }
    )
  }
}

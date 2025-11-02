import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"

/**
 * Endpoint simple para generar hash de password
 * Visitar: GET /api/get-hash?password=admin123
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const password = searchParams.get("password") || "admin123"

    // Generar hash con bcrypt
    const hash = await bcrypt.hash(password, 10)

    return NextResponse.json({
      success: true,
      password: password,
      hash: hash,
      instruction: `Copia este UPDATE y ejecútalo en Supabase SQL Editor:
      
UPDATE usuarios_sistema 
SET password_hash = '${hash}' 
WHERE username = 'admin';`
    })
  } catch (error: any) {
    console.error("[get-hash] Error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

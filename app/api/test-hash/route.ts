import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"

/**
 * Endpoint para probar si un hash coincide con una contraseña
 * GET /api/test-hash?password=admin123&hash=$2a$10$...
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const password = searchParams.get("password") || "admin123"
  const hash = searchParams.get("hash") || ""
  
  if (!hash) {
    return NextResponse.json({
      error: "Falta parámetro 'hash'",
      usage: "/api/test-hash?password=admin123&hash=$2a$10$..."
    })
  }

  const isValid = await bcrypt.compare(password, hash)
  
  return NextResponse.json({
    password,
    hash,
    isValid,
    message: isValid ? "✅ El hash es válido para esta contraseña" : "❌ El hash NO coincide con esta contraseña"
  })
}

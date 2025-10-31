import { NextRequest, NextResponse } from "next/server"

export async function GET(_req: NextRequest) {
  console.log("[TEST] Ruta de test ejecutándose correctamente")
  return NextResponse.json({ 
    success: true, 
    message: "API de test funcionando",
    timestamp: new Date().toISOString()
  })
}

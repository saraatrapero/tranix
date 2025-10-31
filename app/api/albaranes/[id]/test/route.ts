import { NextRequest, NextResponse } from "next/server"

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  console.log("[TEST ALBARAN] ID recibido:", id)
  
  return NextResponse.json({ 
    success: true, 
    message: "Ruta de albarán funcionando",
    albaranId: id,
    timestamp: new Date().toISOString()
  })
}

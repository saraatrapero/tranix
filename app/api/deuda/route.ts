import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextResponse } from "next/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { isValidCronRequest } from "@/lib/cron-auth"
import { cargarResumenDeuda } from "@/lib/deuda-server"

/**
 * Agente de control de deuda (solo lectura).
 * GET /api/deuda -> resumen de facturas pendientes/vencidas por tramo y cliente.
 * Acceso: admin verificado en BD, o cron con CRON_SECRET.
 */
export async function GET(request: Request) {
  if (!isValidCronRequest(request)) {
    const usuario = await getUsuarioActual()
    if (!usuario) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!usuario.activo || !usuario.roles?.includes("admin")) {
      return NextResponse.json({ error: "Requiere rol admin" }, { status: 403 })
    }
  }

  try {
    return NextResponse.json(await cargarResumenDeuda())
  } catch (error) {
    registrarErrorServidor("[API Deuda] Error:", error)
    return NextResponse.json({ error: "Error consultando facturas" }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"

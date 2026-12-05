import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { isValidCronRequest } from "@/lib/cron-auth"
import { calcularDeuda } from "@/lib/deuda"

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

  const supabase = createAdminClient()
  if (!supabase) return NextResponse.json({ error: "Supabase no configurado" }, { status: 500 })

  const { data: facturas, error } = await supabase
    .from("facturas")
    .select("id, numero_factura, cliente_id, fecha_emision, fecha_vencimiento, total, estado")
    .in("estado", ["pendiente", "vencida"])

  if (error) {
    console.error("[API Deuda] Error:", error)
    return NextResponse.json({ error: "Error consultando facturas" }, { status: 500 })
  }

  const hoy = new Date().toISOString().slice(0, 10)
  const resumen = calcularDeuda(facturas || [], hoy)

  // Enriquecer con nombre de cliente
  const ids = resumen.clientes.map((c) => c.cliente_id).filter(Boolean) as string[]
  const nombres = new Map<string, { nombre: string; email: string | null; telefono: string | null }>()
  if (ids.length) {
    const { data: clientes } = await supabase.from("clientes").select("id, nombre, email, telefono").in("id", ids)
    for (const c of clientes || []) nombres.set(c.id, { nombre: c.nombre, email: c.email, telefono: c.telefono })
  }

  return NextResponse.json({
    ...resumen,
    clientes: resumen.clientes.map((c) => ({ ...c, cliente: c.cliente_id ? nombres.get(c.cliente_id) ?? null : null })),
  })
}

export const dynamic = "force-dynamic"

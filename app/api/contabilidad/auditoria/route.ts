import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { isValidCronRequest } from "@/lib/cron-auth"
import { leerTablaCompleta } from "@/lib/backup"
import { auditarVerifactu } from "@/lib/contabilidad-audit"

/**
 * Agente de auditoría contable (solo lectura).
 * GET /api/contabilidad/auditoria -> hallazgos sobre cadena Verifactu, importes y libro de IVA.
 * Acceso: admin verificado o CRON_SECRET.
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

  try {
    const [registros, facturas, libro] = await Promise.all([
      leerTablaCompleta(supabase, "registro_verifactu"),
      leerTablaCompleta(supabase, "facturas"),
      leerTablaCompleta(supabase, "libro_iva_emitidas"),
    ])
    return NextResponse.json(await auditarVerifactu(registros, facturas, libro))
  } catch (e) {
    registrarErrorServidor("[Auditoria Contable] Error:", e)
    return NextResponse.json({ error: "Error ejecutando la auditoría" }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
export const maxDuration = 60

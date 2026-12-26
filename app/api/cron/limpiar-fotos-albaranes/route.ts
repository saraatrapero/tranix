import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { isValidCronRequest } from "@/lib/cron-auth"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

/**
 * Cron job para limpiar fotos de albaranes con más de 4 meses
 * Configurar en Vercel Cron Jobs para ejecutarse mensualmente:
 * 0 0 1 * * (cada día 1 del mes a las 00:00)
 */
export async function GET(request: NextRequest) {
  try {
    // Verificar que la petición viene de Vercel Cron
    if (!isValidCronRequest(request)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const supabase = createAdminClient()
    if (!supabase) {
      return NextResponse.json({ error: "Error de configuración" }, { status: 500 })
    }

    // Ejecutar función de limpieza
    const { data, error } = await supabase.rpc("limpiar_fotos_albaranes_antiguas")

    if (error) {
      registrarErrorServidor("[Cron Limpieza Fotos] Error:", error)
      return NextResponse.json(
        { error: "Error al limpiar fotos", details: error.message },
        { status: 500 }
      )
    }

    const fotosEliminadas = data || 0

    logger.log(`[Cron Limpieza Fotos] ${fotosEliminadas} fotos eliminadas`)

    return NextResponse.json({
      success: true,
      fotosEliminadas,
      fecha: new Date().toISOString(),
      message: `Se eliminaron ${fotosEliminadas} fotos antiguas de albaranes`,
    })
  } catch (error: any) {
    registrarErrorServidor("[Cron Limpieza Fotos] Error general:", error)
    return NextResponse.json(
      { error: error.message || "Error desconocido" },
      { status: 500 }
    )
  }
}

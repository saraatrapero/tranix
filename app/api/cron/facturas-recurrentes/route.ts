import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { isValidCronRequest } from "@/lib/cron-auth"
import { NextResponse } from "next/server"
import { ejecutarProcesoFacturasRecurrentes } from "@/lib/facturacion-recurrente-proceso"

/**
 * Endpoint para procesar facturas recurrentes pendientes
 * Se ejecuta diariamente mediante Vercel Cron
 * 
 * Para probarlo manualmente:
 * GET http://localhost:3000/api/cron/facturas-recurrentes
 */
export async function GET(request: Request) {
  try {
    // Verificar que la petición viene del Cron de Vercel (en producción)
    if (process.env.NODE_ENV === 'production') {
      if (!isValidCronRequest(request)) {
        return NextResponse.json(
          { error: 'No autorizado' },
          { status: 401 }
        )
      }
    }

    logger.log('[Cron] Iniciando procesamiento de facturas recurrentes...')

    // Procesar facturas pendientes
    const resultado = await ejecutarProcesoFacturasRecurrentes()

    if (resultado.success) {
      logger.log('[Cron] Procesamiento completado:', resultado.data)

      return NextResponse.json({
        success: true,
        message: 'Facturas recurrentes procesadas correctamente',
        procesadas: resultado.data?.procesadas,
        errores: resultado.data?.errores,
        timestamp: new Date().toISOString()
      })
    } else {
      registrarErrorServidor('[Cron] Error al procesar facturas:', resultado.error)

      return NextResponse.json(
        {
          success: false,
          error: resultado.error,
          timestamp: new Date().toISOString()
        },
        { status: 500 }
      )
    }
  } catch (error: any) {
    registrarErrorServidor('[Cron] Error inesperado:', error)

    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Error inesperado al procesar facturas',
        timestamp: new Date().toISOString()
      },
      { status: 500 }
    )
  }
}

// Node.js runtime requerido para Server Actions y revalidatePath
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

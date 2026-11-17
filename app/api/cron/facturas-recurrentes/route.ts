import { NextResponse } from "next/server"
import { procesarFacturasRecurrentesPendientes } from "@/app/actions/facturacion-recurrente-actions"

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
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    if (process.env.NODE_ENV === 'production') {
      // Falla cerrado: sin CRON_SECRET configurado nadie puede ejecutar el cron
      if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json(
          { error: 'No autorizado' },
          { status: 401 }
        )
      }
    }

    console.log('[Cron] Iniciando procesamiento de facturas recurrentes...')

    // Procesar facturas pendientes
    const resultado = await procesarFacturasRecurrentesPendientes()

    if (resultado.success) {
      console.log('[Cron] Procesamiento completado:', resultado.data)

      return NextResponse.json({
        success: true,
        message: 'Facturas recurrentes procesadas correctamente',
        procesadas: resultado.data.procesadas,
        errores: resultado.data.errores,
        timestamp: new Date().toISOString()
      })
    } else {
      console.error('[Cron] Error al procesar facturas:', resultado.error)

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
    console.error('[Cron] Error inesperado:', error)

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

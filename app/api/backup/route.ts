import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextResponse } from 'next/server'
import { createBackup, cleanupOldBackups } from '@/lib/backup'
import { isValidCronRequest } from '@/lib/cron-auth'
import { getUsuarioActual } from '@/lib/auth-helpers'

/**
 * API de Backup Manual
 * Endpoint para crear backups bajo demanda
 * 
 * Para backup automático semanal, configurar en Vercel Cron:
 * vercel.json -> crons: [{ path: "/api/backup", schedule: "0 3 * * 0" }]
 */

export async function GET(request: Request) {
  // Autorización: secreto de cron (no se confía en cabeceras falsificables
  // como x-vercel-cron) o admin verificado contra la base de datos
  // (no contra los roles que diga la cookie, que no está firmada).
  if (!isValidCronRequest(request)) {
    const usuario = await getUsuarioActual()
    if (!usuario) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }
    if (!usuario.activo || !usuario.roles?.includes('admin')) {
      return NextResponse.json({ error: 'Requiere rol admin' }, { status: 403 })
    }
  }

  try {
    logger.log('[API Backup] Iniciando backup...')
    
    // Crear backup
    const result = await createBackup()
    
    if (!result.success) {
      return NextResponse.json({
        success: false,
        error: result.error
      }, { status: 500 })
    }

    // Limpiar backups antiguos (mantener últimos 8 = ~2 meses de semanales)
    await cleanupOldBackups(8)

    return NextResponse.json({
      success: true,
      backupId: result.backupId,
      timestamp: result.timestamp,
      tables: result.tables.length,
      totalRows: Object.values(result.rowCounts).reduce((a, b) => a + b, 0),
      details: result.rowCounts
    })

  } catch (error) {
    registrarErrorServidor('[API Backup] Error:', error)
    return NextResponse.json({
      success: false,
      error: 'Error interno del servidor'
    }, { status: 500 })
  }
}

export const dynamic = 'force-dynamic'
export const maxDuration = 60 // 60 segundos máximo para el backup

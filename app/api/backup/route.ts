import { NextResponse } from 'next/server'
import { createBackup, cleanupOldBackups } from '@/lib/backup'

/**
 * API de Backup Manual
 * Endpoint para crear backups bajo demanda
 * 
 * Para backup automático semanal, configurar en Vercel Cron:
 * vercel.json -> crons: [{ path: "/api/backup", schedule: "0 3 * * 0" }]
 */

export async function GET(request: Request) {
  // Verificar autorización (solo admins o cron)
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  
  // Verificar si es llamada desde Vercel Cron
  const isVercelCron = request.headers.get('x-vercel-cron') === '1'
  
  // Verificar si tiene secret correcto
  const hasValidSecret = cronSecret && authHeader === `Bearer ${cronSecret}`
  
  if (!isVercelCron && !hasValidSecret) {
    // Verificar sesión de admin
    const cookies = request.headers.get('cookie') || ''
    const sessionMatch = cookies.match(/user_session=([^;]+)/)
    
    if (!sessionMatch) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }
    
    try {
      const session = JSON.parse(decodeURIComponent(sessionMatch[1]))
      if (!session.roles?.includes('admin')) {
        return NextResponse.json({ error: 'Requiere rol admin' }, { status: 403 })
      }
    } catch {
      return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 })
    }
  }

  try {
    console.log('[API Backup] Iniciando backup...')
    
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
    console.error('[API Backup] Error:', error)
    return NextResponse.json({
      success: false,
      error: 'Error interno del servidor'
    }, { status: 500 })
  }
}

export const dynamic = 'force-dynamic'
export const maxDuration = 60 // 60 segundos máximo para el backup

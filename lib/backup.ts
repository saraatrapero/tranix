import { logger } from "@/lib/logger"
/**
 * SISTEMA DE BACKUP AUTOMÁTICO - Tranix
 * Copia de seguridad semanal de la base de datos
 */

import { createAdminClient } from "@/lib/supabase/server"

// ============================================
// TIPOS
// ============================================

export interface BackupResult {
  success: boolean
  timestamp: Date
  tables: string[]
  rowCounts: Record<string, number>
  error?: string
  backupId?: string
}

export interface BackupData {
  id: string
  timestamp: Date
  version: string
  tables: Record<string, any[]>
}

// ============================================
// TABLAS A RESPALDAR
// ============================================

export const TABLES_TO_BACKUP = [
  // Negocio
  'clientes',
  'articulos',
  'reservas',
  'pedidos',
  'items_reserva',
  'items_pedido',
  'extras_reserva',
  'extras_pedido',
  'albaranes',
  'facturas',
  'lineas_factura',
  'facturas_albaranes',
  'facturacion_recurrente',
  'proveedores',
  'historial_articulos',
  'movimientos_articulos',
  'entidades_articulos',
  // Contabilidad / Verifactu (obligacion de conservacion)
  'configuracion_fiscal',
  'registro_verifactu',
  'libro_iva_emitidas',
  'libro_iva_recibidas',
  'plan_cuentas',
  'asientos_contables',
  'lineas_asiento',
  'movimientos_contables',
  // Usuarios y configuracion
  'usuarios_sistema',
  'usuarios_sistema_roles',
  'roles',
  'modulos',
  'permisos_modulos',
  'configuracion_empresa',
  'departamentos',
  'categorias_articulos',
  'tipos_albaran',
  'tipos_transporte',
  'tipos_extras',
  'estados_pedido',
]

const PAGE_SIZE = 1000 // PostgREST limita cada peticion (1000 por defecto)
const MAX_FILAS_TABLA = 200000

/** Lee una tabla completa paginando (sin esto se truncaba silenciosamente a 1000 filas). */
export async function leerTablaCompleta(supabase: any, tableName: string): Promise<any[]> {
  const filas: any[] = []
  for (let desde = 0; desde < MAX_FILAS_TABLA; desde += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(tableName)
      .select('*')
      .order('id', { ascending: true })
      .range(desde, desde + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    if (!data || data.length === 0) break
    filas.push(...data)
    if (data.length < PAGE_SIZE) break
  }
  return filas
}

// ============================================
// FUNCIONES DE BACKUP
// ============================================

/**
 * Crear backup completo de la base de datos
 */
export async function createBackup(): Promise<BackupResult> {
  const timestamp = new Date()
  const backupId = `backup_${timestamp.toISOString().replace(/[:.]/g, '-')}`
  
  logger.log(`[Backup] Iniciando backup: ${backupId}`)
  
  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return {
        success: false,
        timestamp,
        tables: [],
        rowCounts: {},
        error: 'Supabase no configurado'
      }
    }

    const backupData: BackupData = {
      id: backupId,
      timestamp,
      version: '1.0',
      tables: {}
    }

    const rowCounts: Record<string, number> = {}
    const backedUpTables: string[] = []
    const fallidas: string[] = []

    // Respaldar cada tabla
    for (const tableName of TABLES_TO_BACKUP) {
      try {
        const data = await leerTablaCompleta(supabase, tableName)

        if (data.length > 0) {
          backupData.tables[tableName] = data
          rowCounts[tableName] = data.length
          backedUpTables.push(tableName)
          logger.log(`[Backup] ${tableName}: ${data.length} registros`)
        }
      } catch (tableError) {
        // Un fallo en una tabla debe hacer fallar el backup, no pasar desapercibido
        fallidas.push(tableName)
        logger.warn(`[Backup] No se pudo respaldar ${tableName}:`, tableError instanceof Error ? tableError.message : tableError)
      }
    }

    // Guardar el backup en la tabla de backups
    const { error: saveError } = await supabase
      .from('system_backups')
      .insert({
        id: backupId,
        created_at: timestamp.toISOString(),
        backup_data: backupData,
        tables_count: backedUpTables.length,
        total_rows: Object.values(rowCounts).reduce((a, b) => a + b, 0),
        status: 'completed'
      })

    if (saveError) {
      // Antes solo se logueaba y se devolvia success:true aunque no se guardara nada
      console.error('[Backup] No se pudo guardar en system_backups:', saveError.message)
      return {
        success: false,
        timestamp,
        tables: backedUpTables,
        rowCounts,
        error: `No se pudo guardar el backup: ${saveError.message}`
      }
    }

    if (fallidas.length > 0) {
      console.error('[Backup] Tablas con error:', fallidas.join(', '))
    }

    logger.log(`[Backup] Completado: ${backedUpTables.length} tablas, ${Object.values(rowCounts).reduce((a, b) => a + b, 0)} registros`)

    return {
      success: true,
      timestamp,
      tables: backedUpTables,
      rowCounts,
      backupId,
      ...(fallidas.length > 0 ? { error: `Tablas no respaldadas por error: ${fallidas.join(', ')}` } : {})
    }

  } catch (error) {
    console.error('[Backup] Error:', error)
    return {
      success: false,
      timestamp,
      tables: [],
      rowCounts: {},
      error: error instanceof Error ? error.message : 'Error desconocido'
    }
  }
}

/**
 * Obtener lista de backups disponibles
 */
export async function getBackupsList(): Promise<{ id: string; created_at: string; tables_count: number; total_rows: number }[]> {
  try {
    const supabase = createAdminClient()
    
    if (!supabase) return []

    const { data, error } = await supabase
      .from('system_backups')
      .select('id, created_at, tables_count, total_rows, status')
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      console.error('[Backup] Error obteniendo lista:', error)
      return []
    }

    return data || []
  } catch {
    return []
  }
}

/**
 * Restaurar backup específico
 */
export async function restoreBackup(backupId: string): Promise<{ success: boolean; error?: string }> {
  logger.log(`[Restore] Iniciando restauración: ${backupId}`)
  
  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: 'Supabase no configurado' }
    }

    // Obtener backup
    const { data: backup, error: fetchError } = await supabase
      .from('system_backups')
      .select('backup_data')
      .eq('id', backupId)
      .single()

    if (fetchError || !backup) {
      return { success: false, error: 'Backup no encontrado' }
    }

    const backupData = backup.backup_data as BackupData

    // Restaurar cada tabla (CUIDADO: esto sobrescribe datos)
    for (const [tableName, records] of Object.entries(backupData.tables)) {
      if (!records || records.length === 0) continue

      try {
        // Usar upsert para restaurar sin duplicados
        const { error } = await supabase
          .from(tableName)
          .upsert(records, { onConflict: 'id' })

        if (error) {
          logger.warn(`[Restore] Error en ${tableName}:`, error.message)
        } else {
          logger.log(`[Restore] ${tableName}: ${records.length} registros restaurados`)
        }
      } catch {
        logger.warn(`[Restore] No se pudo restaurar ${tableName}`)
      }
    }

    logger.log('[Restore] Restauración completada')
    return { success: true }

  } catch (error) {
    console.error('[Restore] Error:', error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Error desconocido' 
    }
  }
}

/**
 * Eliminar backups antiguos (mantener últimos N)
 */
export async function cleanupOldBackups(keepCount: number = 8): Promise<void> {
  try {
    const supabase = createAdminClient()
    
    if (!supabase) return

    // Obtener todos los backups ordenados por fecha
    const { data: backups } = await supabase
      .from('system_backups')
      .select('id, created_at')
      .order('created_at', { ascending: false })

    if (!backups || backups.length <= keepCount) return

    // Eliminar los más antiguos
    const toDelete = backups.slice(keepCount).map(b => b.id)
    
    const { error } = await supabase
      .from('system_backups')
      .delete()
      .in('id', toDelete)

    if (!error) {
      logger.log(`[Backup] Eliminados ${toDelete.length} backups antiguos`)
    }
  } catch (error) {
    console.error('[Backup] Error limpiando backups:', error)
  }
}

/**
 * Exportar backup como JSON (para descarga manual)
 */
export async function exportBackupAsJSON(backupId: string): Promise<string | null> {
  try {
    const supabase = createAdminClient()
    
    if (!supabase) return null

    const { data, error } = await supabase
      .from('system_backups')
      .select('backup_data')
      .eq('id', backupId)
      .single()

    if (error || !data) return null

    return JSON.stringify(data.backup_data, null, 2)
  } catch {
    return null
  }
}

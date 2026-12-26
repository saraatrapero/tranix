"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { asegurarAdmin } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { createBackup, getBackupsList, restoreBackup, cleanupOldBackups, exportBackupAsJSON } from "@/lib/backup"
import { revalidatePath } from "next/cache"

// ============================================
// TIPOS
// ============================================

export interface BackupInfo {
  id: string
  created_at: string
  tables_count: number
  total_rows: number
  size_estimate?: string
  status: string
  type?: "manual" | "automatic" | "scheduled"
  notes?: string
}

export interface BackupConfig {
  id?: string
  enabled: boolean
  frequency: "daily" | "weekly" | "monthly"
  day_of_week?: number // 0-6 (domingo-sábado)
  day_of_month?: number // 1-31
  time: string // HH:MM
  keep_count: number // Número de backups a mantener
  notify_email?: string
  last_backup?: string
  next_backup?: string
  updated_at?: string
}

// ============================================
// OBTENER BACKUPS
// ============================================

/**
 * Obtener lista de todos los backups
 */
export async function getBackups(): Promise<{ success: boolean; data: BackupInfo[]; error?: string }> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, data: [], error: "Base de datos no disponible" }
    }

    const { data, error } = await supabase
      .from("system_backups")
      .select("id, created_at, tables_count, total_rows, status, type, notes")
      .order("created_at", { ascending: false })
      .limit(100)

    if (error) {
      // Si la tabla no existe, retornar error específico
      if (error.code === "42P01" || error.message?.includes("does not exist")) {
        logger.log("[Backup] La tabla system_backups no existe. Ejecuta el script SQL.")
        return { success: false, data: [], error: "La tabla de backups no existe. Ejecuta el script scripts/45-backup-security-tables.sql en Supabase." }
      }
      registrarErrorServidor("[Backup] Error obteniendo backups:", error)
      return { success: false, data: [], error: error.message }
    }

    // Estimar tamaño basándose en total_rows
    const backupsWithSize = (data || []).map(backup => ({
      ...backup,
      size_estimate: estimateSize(backup.total_rows)
    }))

    return { success: true, data: backupsWithSize }
  } catch (error) {
    registrarErrorServidor("[Backup] Error:", error)
    return { success: false, data: [], error: "Error al obtener backups" }
  }
}

/**
 * Estimar tamaño del backup
 */
function estimateSize(totalRows: number): string {
  // Estimación aproximada: ~500 bytes por fila
  const bytes = totalRows * 500
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// ============================================
// CREAR BACKUP
// ============================================

/**
 * Crear un backup manual
 */
export async function createManualBackup(notes?: string): Promise<{ success: boolean; backupId?: string; error?: string }> {
  await asegurarAdmin()

  try {
    logger.log("[Backup] Creando backup manual...")
    
    const result = await createBackup()
    
    if (!result.success) {
      return { success: false, error: result.error }
    }

    // Actualizar el backup con información adicional
    if (result.backupId) {
      const supabase = createAdminClient()
      if (supabase) {
        await supabase
          .from("system_backups")
          .update({ 
            type: "manual",
            notes: notes || "Backup manual"
          })
          .eq("id", result.backupId)
      }
    }

    revalidatePath("/admin/seguridad")
    
    return { 
      success: true, 
      backupId: result.backupId 
    }
  } catch (error) {
    registrarErrorServidor("[Backup] Error creando backup:", error)
    return { success: false, error: "Error al crear backup" }
  }
}

// ============================================
// RESTAURAR BACKUP
// ============================================

/**
 * Restaurar un backup específico
 */
export async function restoreBackupAction(backupId: string): Promise<{ success: boolean; error?: string }> {
  await asegurarAdmin()

  try {
    logger.log("[Backup] Restaurando backup:", backupId)
    
    // Primero crear un backup de seguridad antes de restaurar
    const safetyBackup = await createBackup()
    logger.log("[Backup] Backup de seguridad creado:", safetyBackup.backupId)

    // Marcar el backup de seguridad
    const supabase = createAdminClient()
    if (supabase && safetyBackup.backupId) {
      await supabase
        .from("system_backups")
        .update({ 
          type: "automatic",
          notes: `Backup automático antes de restaurar ${backupId}`
        })
        .eq("id", safetyBackup.backupId)
    }

    // Restaurar el backup solicitado
    const result = await restoreBackup(backupId)
    
    revalidatePath("/admin/seguridad")
    
    return result
  } catch (error) {
    registrarErrorServidor("[Backup] Error restaurando:", error)
    return { success: false, error: "Error al restaurar backup" }
  }
}

// ============================================
// ELIMINAR BACKUP
// ============================================

/**
 * Eliminar un backup específico
 */
export async function deleteBackup(backupId: string): Promise<{ success: boolean; error?: string }> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    const { error } = await supabase
      .from("system_backups")
      .delete()
      .eq("id", backupId)

    if (error) {
      registrarErrorServidor("[Backup] Error eliminando:", error)
      return { success: false, error: error.message }
    }

    revalidatePath("/admin/seguridad")
    
    return { success: true }
  } catch (error) {
    registrarErrorServidor("[Backup] Error:", error)
    return { success: false, error: "Error al eliminar backup" }
  }
}

// ============================================
// EXPORTAR BACKUP
// ============================================

/**
 * Exportar backup como JSON para descarga
 */
export async function exportBackup(backupId: string): Promise<{ success: boolean; data?: string; filename?: string; error?: string }> {
  await asegurarAdmin()

  try {
    const json = await exportBackupAsJSON(backupId)
    
    if (!json) {
      return { success: false, error: "No se pudo exportar el backup" }
    }

    const filename = `tranix_backup_${backupId}.json`
    
    return { 
      success: true, 
      data: json,
      filename
    }
  } catch (error) {
    registrarErrorServidor("[Backup] Error exportando:", error)
    return { success: false, error: "Error al exportar backup" }
  }
}

// ============================================
// CONFIGURACIÓN DE BACKUPS
// ============================================

/**
 * Obtener configuración de backups automáticos
 */
export async function getBackupConfig(): Promise<{ success: boolean; data?: BackupConfig; error?: string }> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    const { data, error } = await supabase
      .from("backup_config")
      .select("*")
      .single()

    if (error) {
      // Si no existe configuración, devolver valores por defecto
      if (error.code === "PGRST116" || error.code === "42P01") {
        return { 
          success: true, 
          data: {
            enabled: true,
            frequency: "weekly",
            day_of_week: 0, // Domingo
            time: "03:00",
            keep_count: 8
          }
        }
      }
      return { success: false, error: error.message }
    }

    return { success: true, data }
  } catch (error) {
    registrarErrorServidor("[Backup] Error obteniendo config:", error)
    return { success: false, error: "Error al obtener configuración" }
  }
}

/**
 * Guardar configuración de backups automáticos
 */
export async function saveBackupConfig(config: BackupConfig): Promise<{ success: boolean; error?: string }> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    // Calcular próximo backup
    const nextBackup = calculateNextBackup(config)

    const configData = {
      ...config,
      next_backup: nextBackup,
      updated_at: new Date().toISOString()
    }

    // Intentar actualizar o insertar
    const { error } = await supabase
      .from("backup_config")
      .upsert(configData, { onConflict: "id" })

    if (error) {
      registrarErrorServidor("[Backup] Error guardando config:", error)
      return { success: false, error: error.message }
    }

    revalidatePath("/admin/seguridad")
    
    return { success: true }
  } catch (error) {
    registrarErrorServidor("[Backup] Error:", error)
    return { success: false, error: "Error al guardar configuración" }
  }
}

/**
 * Calcular fecha del próximo backup programado
 */
function calculateNextBackup(config: BackupConfig): string {
  const now = new Date()
  const [hours, minutes] = config.time.split(":").map(Number)
  
  let next = new Date(now)
  next.setHours(hours, minutes, 0, 0)

  // Si ya pasó la hora hoy, empezar desde mañana
  if (next <= now) {
    next.setDate(next.getDate() + 1)
  }

  switch (config.frequency) {
    case "daily":
      // Ya está configurado para el próximo día
      break
    
    case "weekly":
      // Encontrar el próximo día de la semana configurado
      const targetDay = config.day_of_week || 0
      while (next.getDay() !== targetDay) {
        next.setDate(next.getDate() + 1)
      }
      break
    
    case "monthly":
      // Encontrar el próximo día del mes configurado
      const targetDayOfMonth = config.day_of_month || 1
      next.setDate(targetDayOfMonth)
      if (next <= now) {
        next.setMonth(next.getMonth() + 1)
      }
      break
  }

  return next.toISOString()
}

// ============================================
// LIMPIAR BACKUPS ANTIGUOS
// ============================================

/**
 * Limpiar backups antiguos manteniendo los últimos N
 */
export async function cleanupBackups(keepCount?: number): Promise<{ success: boolean; deleted?: number; error?: string }> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    // Obtener configuración para saber cuántos mantener
    const configResult = await getBackupConfig()
    const count = keepCount || configResult.data?.keep_count || 8

    // Obtener todos los backups ordenados
    const { data: backups } = await supabase
      .from("system_backups")
      .select("id")
      .order("created_at", { ascending: false })

    if (!backups || backups.length <= count) {
      return { success: true, deleted: 0 }
    }

    // Eliminar los más antiguos
    const toDelete = backups.slice(count).map(b => b.id)
    
    const { error } = await supabase
      .from("system_backups")
      .delete()
      .in("id", toDelete)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath("/admin/seguridad")
    
    return { success: true, deleted: toDelete.length }
  } catch (error) {
    registrarErrorServidor("[Backup] Error limpiando:", error)
    return { success: false, error: "Error al limpiar backups" }
  }
}

// ============================================
// ESTADÍSTICAS
// ============================================

/**
 * Obtener estadísticas de backups
 */
export async function getBackupStats(): Promise<{ 
  success: boolean
  data?: {
    totalBackups: number
    lastBackup?: string
    nextScheduledBackup?: string
    totalSizeEstimate: string
    backupsThisMonth: number
    oldestBackup?: string
  }
  error?: string 
}> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    // Obtener todos los backups
    const { data: backups, error } = await supabase
      .from("system_backups")
      .select("id, created_at, total_rows")
      .order("created_at", { ascending: false })

    if (error && error.code !== "42P01") {
      return { success: false, error: error.message }
    }

    const backupList = backups || []
    
    // Calcular estadísticas
    const now = new Date()
    const thisMonth = now.getMonth()
    const thisYear = now.getFullYear()
    
    const backupsThisMonth = backupList.filter(b => {
      const date = new Date(b.created_at)
      return date.getMonth() === thisMonth && date.getFullYear() === thisYear
    }).length

    const totalRows = backupList.reduce((sum, b) => sum + (b.total_rows || 0), 0)

    // Obtener próximo backup programado
    const configResult = await getBackupConfig()

    return {
      success: true,
      data: {
        totalBackups: backupList.length,
        lastBackup: backupList[0]?.created_at,
        nextScheduledBackup: configResult.data?.next_backup,
        totalSizeEstimate: estimateSize(totalRows),
        backupsThisMonth,
        oldestBackup: backupList[backupList.length - 1]?.created_at
      }
    }
  } catch (error) {
    registrarErrorServidor("[Backup] Error obteniendo stats:", error)
    return { success: false, error: "Error al obtener estadísticas" }
  }
}

/**
 * Restaurar desde archivo JSON externo
 */
export async function restoreFromExternalFile(jsonContent: string, notes?: string): Promise<{ 
  success: boolean
  backupId?: string
  restored?: {
    tablesCount: number
    totalRows: number
  }
  error?: string 
}> {
  await asegurarAdmin()

  try {
    logger.log("[Backup] Restaurando desde archivo externo...")
    
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    // Parsear el JSON
    let backupData: any
    try {
      backupData = JSON.parse(jsonContent)
    } catch (e) {
      return { success: false, error: "El archivo no tiene formato JSON válido" }
    }

    // Validar estructura del backup
    if (!backupData.tables || typeof backupData.tables !== "object") {
      return { success: false, error: "El archivo no tiene la estructura de backup esperada" }
    }

    const tables = backupData.tables
    const tableNames = Object.keys(tables)
    
    if (tableNames.length === 0) {
      return { success: false, error: "El backup no contiene datos de tablas" }
    }

    // Crear backup de seguridad antes de restaurar
    logger.log("[Backup] Creando backup de seguridad antes de restaurar...")
    const safetyBackup = await createBackup()
    
    if (safetyBackup.backupId) {
      await supabase
        .from("system_backups")
        .update({ 
          type: "automatic",
          notes: "Backup automático antes de restaurar archivo externo"
        })
        .eq("id", safetyBackup.backupId)
    }

    // Restaurar cada tabla
    let totalRows = 0
    const errors: string[] = []

    for (const tableName of tableNames) {
      const tableData = tables[tableName]
      
      if (!Array.isArray(tableData) || tableData.length === 0) {
        continue
      }

      try {
        // Limpiar tabla antes de restaurar
        const { error: deleteError } = await supabase
          .from(tableName)
          .delete()
          .neq("id", "00000000-0000-0000-0000-000000000000") // Truco para borrar todo

        if (deleteError && deleteError.code !== "PGRST116") {
          errors.push(`Error limpiando ${tableName}: ${deleteError.message}`)
          continue
        }

        // Insertar datos
        const { error: insertError } = await supabase
          .from(tableName)
          .insert(tableData)

        if (insertError) {
          errors.push(`Error insertando en ${tableName}: ${insertError.message}`)
        } else {
          totalRows += tableData.length
          logger.log(`[Backup] Restaurada tabla ${tableName}: ${tableData.length} registros`)
        }
      } catch (tableError: any) {
        errors.push(`Error en tabla ${tableName}: ${tableError.message}`)
      }
    }

    // Guardar registro del backup importado
    const backupId = `external_${Date.now()}`
    await supabase
      .from("system_backups")
      .insert({
        id: backupId,
        backup_data: backupData,
        tables_count: tableNames.length,
        total_rows: totalRows,
        status: errors.length === 0 ? "completed" : "partial",
        type: "manual",
        notes: notes || `Restaurado desde archivo externo${errors.length > 0 ? ` (${errors.length} errores)` : ""}`
      })

    revalidatePath("/admin/seguridad")

    if (errors.length > 0) {
      registrarErrorServidor("[Backup] Errores durante restauración:", errors)
      return { 
        success: true, 
        backupId,
        restored: { tablesCount: tableNames.length, totalRows },
        error: `Restauración parcial: ${errors.join("; ")}`
      }
    }

    return { 
      success: true, 
      backupId,
      restored: { tablesCount: tableNames.length, totalRows }
    }
  } catch (error) {
    registrarErrorServidor("[Backup] Error restaurando desde archivo:", error)
    return { success: false, error: "Error al restaurar desde archivo externo" }
  }
}

/**
 * Validar archivo de backup sin restaurar
 */
export async function validateExternalBackup(jsonContent: string): Promise<{
  success: boolean
  valid?: boolean
  details?: {
    tablesCount: number
    totalRows: number
    tables: { name: string; rows: number }[]
    createdAt?: string
    version?: string
  }
  error?: string
}> {
  await asegurarAdmin()

  try {
    let backupData: any
    try {
      backupData = JSON.parse(jsonContent)
    } catch (e) {
      return { success: false, valid: false, error: "El archivo no tiene formato JSON válido" }
    }

    if (!backupData.tables || typeof backupData.tables !== "object") {
      return { success: false, valid: false, error: "Estructura de backup inválida" }
    }

    const tables = backupData.tables
    const tableNames = Object.keys(tables)
    
    const tableDetails = tableNames.map(name => ({
      name,
      rows: Array.isArray(tables[name]) ? tables[name].length : 0
    }))

    const totalRows = tableDetails.reduce((sum, t) => sum + t.rows, 0)

    return {
      success: true,
      valid: tableNames.length > 0 && totalRows > 0,
      details: {
        tablesCount: tableNames.length,
        totalRows,
        tables: tableDetails,
        createdAt: backupData.created_at || backupData.metadata?.created_at,
        version: backupData.version || backupData.metadata?.version
      }
    }
  } catch (error) {
    return { success: false, valid: false, error: "Error al validar archivo" }
  }
}

/**
 * Verificar integridad de un backup
 */
export async function verifyBackupIntegrity(backupId: string): Promise<{ 
  success: boolean
  valid?: boolean
  details?: {
    tablesCount: number
    totalRows: number
    hasRequiredTables: boolean
    missingTables: string[]
  }
  error?: string 
}> {
  await asegurarAdmin()

  try {
    const supabase = createAdminClient()
    
    if (!supabase) {
      return { success: false, error: "Base de datos no disponible" }
    }

    const { data, error } = await supabase
      .from("system_backups")
      .select("backup_data")
      .eq("id", backupId)
      .single()

    if (error || !data) {
      return { success: false, error: "Backup no encontrado" }
    }

    const backupData = data.backup_data as any
    const tables = backupData?.tables || {}
    
    // Tablas requeridas para un backup válido
    const requiredTables = ["clientes", "articulos", "reservas", "pedidos"]
    const existingTables = Object.keys(tables)
    const missingTables = requiredTables.filter(t => !existingTables.includes(t) || tables[t].length === 0)

    const totalRows = Object.values(tables).reduce((sum: number, arr: any) => sum + (arr?.length || 0), 0)

    return {
      success: true,
      valid: missingTables.length === 0 && totalRows > 0,
      details: {
        tablesCount: existingTables.length,
        totalRows,
        hasRequiredTables: missingTables.length === 0,
        missingTables
      }
    }
  } catch (error) {
    registrarErrorServidor("[Backup] Error verificando:", error)
    return { success: false, error: "Error al verificar backup" }
  }
}

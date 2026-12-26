import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { isValidCronRequest } from "@/lib/cron-auth"
import { TABLES_TO_BACKUP } from "@/lib/backup"
import { evaluarBackup } from "@/lib/backup-verify"

/**
 * Agente de verificación de backups (solo lectura).
 * GET /api/backup/verificar -> compara el último backup con la BD viva.
 * Devuelve 200 con estado ok|aviso|critico. Acceso: admin verificado o CRON_SECRET.
 */
const CRITICAS = ["clientes", "facturas", "registro_verifactu", "libro_iva_emitidas", "usuarios_sistema"]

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

  const { data: ultimo, error } = await supabase
    .from("system_backups")
    .select("id, created_at, backup_data")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    registrarErrorServidor("[Verificar Backup] Error:", error)
    return NextResponse.json({ error: "No se pudo leer system_backups" }, { status: 500 })
  }

  const filasBackup: Record<string, number> = {}
  const tablas = (ultimo?.backup_data as any)?.tables
  if (tablas && typeof tablas === "object") {
    for (const [t, filas] of Object.entries(tablas)) filasBackup[t] = Array.isArray(filas) ? filas.length : 0
  }

  const filasVivas: Record<string, number | null> = {}
  await Promise.all(
    TABLES_TO_BACKUP.map(async (t) => {
      const { count, error: e } = await supabase.from(t).select("*", { count: "exact", head: true })
      filasVivas[t] = e ? null : count ?? 0
    }),
  )

  const resultado = evaluarBackup({
    existe: !!ultimo,
    creadoEn: ultimo?.created_at,
    ahora: new Date().toISOString(),
    filasBackup,
    filasVivas,
    criticas: CRITICAS,
  })

  return NextResponse.json({
    backupId: ultimo?.id ?? null,
    creadoEn: ultimo?.created_at ?? null,
    ...resultado,
    tablasNoAccesibles: Object.entries(filasVivas).filter(([, v]) => v === null).map(([t]) => t),
  })
}

export const dynamic = "force-dynamic"
export const maxDuration = 60

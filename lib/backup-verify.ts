/**
 * Verificación de backups (lógica pura, testeable).
 * Un backup que nunca se comprueba no es un backup: aquí se valida que existe,
 * que es reciente, que contiene las tablas críticas y que no está vacío frente
 * a la base de datos viva.
 */

export type EstadoBackup = "ok" | "aviso" | "critico"

export interface EntradaVerificacion {
  existe: boolean
  creadoEn?: string | null // ISO
  ahora: string // ISO
  /** filas por tabla dentro del backup */
  filasBackup: Record<string, number>
  /** filas por tabla en la BD viva (null = no se pudo contar / tabla inexistente) */
  filasVivas: Record<string, number | null>
  /** tablas que nunca pueden faltar si tienen datos */
  criticas: string[]
  /** antigüedad máxima aceptable en días (backup semanal => 8) */
  maxDias?: number
}

export interface ResultadoVerificacion {
  estado: EstadoBackup
  edadDias: number | null
  problemas: { nivel: "aviso" | "critico"; tabla?: string; mensaje: string }[]
  tablasSinRespaldar: string[]
}

export function evaluarBackup(e: EntradaVerificacion): ResultadoVerificacion {
  const problemas: ResultadoVerificacion["problemas"] = []
  const tablasSinRespaldar: string[] = []

  if (!e.existe) {
    return {
      estado: "critico",
      edadDias: null,
      problemas: [{ nivel: "critico", mensaje: "No hay ningún backup guardado" }],
      tablasSinRespaldar,
    }
  }

  const maxDias = e.maxDias ?? 8
  let edadDias: number | null = null
  if (e.creadoEn) {
    edadDias = Math.floor((Date.parse(e.ahora) - Date.parse(e.creadoEn)) / 86_400_000)
    if (edadDias > maxDias) {
      problemas.push({ nivel: "critico", mensaje: `El último backup tiene ${edadDias} días (máximo ${maxDias})` })
    }
  } else {
    problemas.push({ nivel: "aviso", mensaje: "El backup no tiene fecha de creación" })
  }

  const totalBackup = Object.values(e.filasBackup).reduce((a, b) => a + b, 0)
  if (totalBackup === 0) {
    problemas.push({ nivel: "critico", mensaje: "El backup está vacío (0 filas)" })
  }

  for (const [tabla, vivas] of Object.entries(e.filasVivas)) {
    if (vivas === null || vivas === 0) continue
    const enBackup = e.filasBackup[tabla] ?? 0
    if (enBackup === 0) {
      tablasSinRespaldar.push(tabla)
      problemas.push({
        nivel: e.criticas.includes(tabla) ? "critico" : "aviso",
        tabla,
        mensaje: `La tabla tiene ${vivas} filas pero el backup tiene 0`,
      })
    } else if (enBackup < vivas * 0.5 && vivas - enBackup > 50) {
      // Posible truncado (p. ej. límite de filas por petición)
      problemas.push({
        nivel: "aviso",
        tabla,
        mensaje: `El backup tiene ${enBackup} filas y la tabla ${vivas}: posible copia incompleta`,
      })
    }
  }

  const estado: EstadoBackup = problemas.some((p) => p.nivel === "critico") ? "critico" : problemas.length ? "aviso" : "ok"
  return { estado, edadDias, problemas, tablasSinRespaldar }
}

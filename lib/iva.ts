/** Tipos de IVA que se pueden asignar a un cliente (por defecto el general). */
export const TIPOS_IVA = [21, 10, 0] as const
export const IVA_GENERAL = 21

/**
 * Motivos habituales para facturar al 0 %. Es texto que se imprime en la factura:
 * confirmar con la gestoría cuál corresponde a cada cliente.
 */
export const MOTIVOS_EXENCION = [
  "Operación exenta de IVA (art. 20 Ley 37/1992)",
  "Prestación intracomunitaria: inversión del sujeto pasivo (arts. 69 y 84 Ley 37/1992)",
  "Operación no sujeta al IVA (servicio localizado fuera del territorio de aplicación del impuesto)",
] as const

/** Tipo válido (21, 10 o 0); cualquier otro valor o ausencia → 21. */
export function normalizarTipoIva(v: unknown): number {
  const n = Number(v)
  return (TIPOS_IVA as readonly number[]).includes(n) ? n : IVA_GENERAL
}

export const cuotaIva = (base: number, tipo: number) => Math.round(base * tipo) / 100

/** Etiqueta para totales: «IVA (21%)», «IVA (0%)». */
export const etiquetaIva = (tipo: number) => `IVA (${Number.isInteger(tipo) ? tipo : tipo.toFixed(2)}%)`

/** Tipo a partir de base y cuota guardadas (para documentos antiguos sin tipo). */
export function tipoDesdeImportes(base: number, cuota: number, porDefecto = IVA_GENERAL): number {
  if (!base) return porDefecto
  return normalizarTipoIva(Math.round((Number(cuota) / Number(base)) * 100))
}

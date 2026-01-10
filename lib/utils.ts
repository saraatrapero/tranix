import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Formatea una cantidad monetaria al formato español
 * Ejemplo: 1234.56 → "1.234,56 €"
 * @param amount Cantidad numérica
 * @param includeSymbol Si se debe incluir el símbolo €
 * @returns String formateado
 */
export function formatCurrency(amount: number | string | null | undefined, includeSymbol: boolean = true): string {
  // Manejar valores nulos o indefinidos
  if (amount === null || amount === undefined || amount === '') {
    return includeSymbol ? '0,00 €' : '0,00'
  }

  // Convertir a número si es string
  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount

  // Validar que sea un número válido
  if (isNaN(numAmount)) {
    return includeSymbol ? '0,00 €' : '0,00'
  }

  // Formatear con configuración española (es-ES)
  const formatted = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numAmount)

  return includeSymbol ? `${formatted} €` : formatted
}

/**
 * Parsea un string con formato monetario español a número
 * Ejemplo: "1.234,56 €" → 1234.56
 * @param value String con formato monetario
 * @returns Número parseado
 */
export function parseCurrency(value: string): number {
  if (!value || typeof value !== 'string') {
    return 0
  }

  // Eliminar símbolo de euro y espacios
  let cleaned = value.replace(/€/g, '').trim()

  // Reemplazar puntos de miles (separador de miles en español)
  cleaned = cleaned.replace(/\./g, '')

  // Reemplazar coma decimal por punto (formato estándar para parseFloat)
  cleaned = cleaned.replace(/,/g, '.')

  const parsed = parseFloat(cleaned)
  return isNaN(parsed) ? 0 : parsed
}

/**
 * Configuración centralizada para búsquedas de direcciones y geocodificación
 * Todas las búsquedas están optimizadas para España
 */

export const GEOCODING_CONFIG = {
  // País por defecto
  COUNTRY: "España",
  COUNTRY_CODE: "es",
  
  // Nominatim API (OpenStreetMap)
  NOMINATIM_LIMIT: 8,
  MIN_SEARCH_LENGTH: 3,
  USER_AGENT: "TranixApp/1.0",
  
  // Códigos postales
  CP_LENGTH: 5,
  CP_PATTERN: /^\d{5}$/,
  
  // Debounce timings (ms)
  DEBOUNCE_SEARCH: 800,
  DEBOUNCE_CP: 500,
} as const

/**
 * Construye la URL para búsqueda de direcciones en Nominatim
 * Centraliza la lógica de búsqueda solo en España
 */
export function buildNominatimSearchUrl(query: string, limit?: number): string {
  const searchQuery = encodeURIComponent(`${query}, ${GEOCODING_CONFIG.COUNTRY}`)
  const resultLimit = limit || GEOCODING_CONFIG.NOMINATIM_LIMIT
  
  return `https://nominatim.openstreetmap.org/search?q=${searchQuery}&format=json&addressdetails=1&countrycodes=${GEOCODING_CONFIG.COUNTRY_CODE}&limit=${resultLimit}`
}

/**
 * Construye la URL para búsqueda de código postal
 * Solo funciona para códigos postales españoles
 */
export function buildPostalCodeUrl(postalCode: string): string {
  return `https://api.zippopotam.us/${GEOCODING_CONFIG.COUNTRY_CODE}/${postalCode}`
}

/**
 * Headers requeridos para Nominatim API
 */
export function getNominatimHeaders(): HeadersInit {
  return {
    'User-Agent': GEOCODING_CONFIG.USER_AGENT
  }
}

/**
 * Valida si un código postal español es válido
 */
export function isValidSpanishPostalCode(cp: string): boolean {
  return GEOCODING_CONFIG.CP_PATTERN.test(cp.trim())
}

/**
 * Normaliza un código postal eliminando espacios
 */
export function normalizePostalCode(cp: string): string {
  return cp.replace(/\s+/g, '').trim()
}

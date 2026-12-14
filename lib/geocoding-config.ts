/**
 * Configuración centralizada para búsquedas de direcciones y geocodificación
 * Todas las búsquedas están optimizadas para España
 * 
 * Las búsquedas se hacen en el servidor (lib/geocoding-server.ts, ruta /api/geocode):
 * CartoCiudad (IGN) -> Photon -> Nominatim. Aquí solo quedan constantes y validación de CP.
 */

export const GEOCODING_CONFIG = {
  // País por defecto
  COUNTRY: "España",
  COUNTRY_CODE: "es",
  
  // CartoCiudad API (API oficial del IGN de España)
  CARTOCIUDAD_URL: "https://www.cartociudad.es/geocoder/api/geocoder",
  CARTOCIUDAD_LIMIT: 10,
  
  // Nominatim API (OpenStreetMap) - Fallback
  NOMINATIM_LIMIT: 8,
  MIN_SEARCH_LENGTH: 3,
  USER_AGENT: "TranixApp/1.0",
  
  // Códigos postales
  CP_LENGTH: 5,
  CP_PATTERN: /^\d{5}$/,
  
  // Debounce timings (ms)
  DEBOUNCE_SEARCH: 600,
  DEBOUNCE_CP: 500,
} as const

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

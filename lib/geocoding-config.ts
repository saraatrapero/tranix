/**
 * Configuración centralizada para búsquedas de direcciones y geocodificación
 * Todas las búsquedas están optimizadas para España
 * 
 * APIs utilizadas:
 * 1. CartoCiudad (IGN) - API oficial española, datos precisos
 * 2. Nominatim (OpenStreetMap) - Fallback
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
 * Construye la URL para búsqueda con CartoCiudad (API oficial española)
 * Más precisa y rápida que Nominatim para direcciones españolas
 */
export function buildCartoCiudadSearchUrl(query: string, limit?: number): string {
  const resultLimit = limit || GEOCODING_CONFIG.CARTOCIUDAD_LIMIT
  return `${GEOCODING_CONFIG.CARTOCIUDAD_URL}/find?q=${encodeURIComponent(query)}&limit=${resultLimit}&no_process=false&countrycode=es`
}

/**
 * Construye la URL para búsqueda de direcciones en Nominatim (Fallback)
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

/**
 * Parsea resultado de CartoCiudad a formato común
 */
export interface ParsedAddress {
  display_name: string
  road?: string
  house_number?: string
  postcode?: string
  city?: string
  province?: string
  full_address?: string
}

export function parseCartoCiudadResult(result: any): ParsedAddress {
  return {
    display_name: result.address || result.label || '',
    road: result.tip_via || '',
    house_number: result.portal || '',
    postcode: result.postalCode || result.cod_postal || '',
    city: result.municipio || result.muni || '',
    province: result.provincia || result.prov || '',
    full_address: result.address || result.label || ''
  }
}

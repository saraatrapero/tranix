# Búsqueda de Direcciones - Configuración Centralizada

## 🎯 Objetivo

Todas las búsquedas de direcciones y códigos postales en la aplicación están **centralizadas para España** usando las **APIs oficiales españolas**.

## 📍 APIs Utilizadas

### 1. **CartoCiudad (IGN)** - API Principal ⭐
- **Fuente**: Instituto Geográfico Nacional de España
- **Calidad**: Datos oficiales del gobierno español
- **Ventajas**: 
  - ✅ Direcciones precisas y actualizadas
  - ✅ Incluye números de portal
  - ✅ Códigos postales exactos
  - ✅ Sin límite de rate
  - ✅ Gratuita
- **URL**: `https://www.cartociudad.es/geocoder/api/geocoder`
- **Ejemplo**: "Calle Mayor 1 Madrid" → Resultados instantáneos y precisos

### 2. **Nominatim (OpenStreetMap)** - Fallback
- **Uso**: Solo si CartoCiudad falla
- **Filtrado**: Solo España (`countrycodes=es`)

### 3. **Zippopotam** - Códigos Postales
- **Validación**: Códigos postales de 5 dígitos
- **Autocompleta**: Municipio y provincia

## 📦 Componentes

### 1. `components/direccion-autocomplete.tsx`
Componente completo con:
- Autocompletado de direcciones
- Búsqueda por código postal
- Validación automática
- Sugerencias en tiempo real

**Uso:**
\`\`\`tsx
<DireccionAutocomplete
  value={{ calle, codigoPostal, municipio, provincia }}
  onChange={(data) => setDireccion(data)}
  disabled={false}
/>
\`\`\`

### 2. `components/ui/direccion-autocomplete.tsx`
Versión simplificada para formularios básicos.

**Uso:**
\`\`\`tsx
<DireccionAutocomplete
  value={direccion}
  onChange={setDireccion}
  onSelect={(data) => console.log(data)}
/>
\`\`\`

## 🛠️ Funciones Auxiliares

\`\`\`typescript
// Construir URL de búsqueda
buildNominatimSearchUrl(query: string, limit?: number): string

// Construir URL de código postal
buildPostalCodeUrl(postalCode: string): string

// Headers requeridos
getNominatimHeaders(): HeadersInit

// Validar CP español
isValidSpanishPostalCode(cp: string): boolean

// Normalizar CP
normalizePostalCode(cp: string): string
\`\`\`

## ✅ Ventajas

1. **Centralizado**: Una sola fuente de configuración
2. **Optimizado**: Solo resultados de España
3. **Reutilizable**: Misma lógica en todos los componentes
4. **Mantenible**: Cambios en un solo lugar
5. **Performante**: Debounce configurado óptimamente

## 🔄 Comportamiento

### Búsqueda de Direcciones:
1. Usuario escribe mínimo 3 caracteres
2. Espera 800ms (debounce)
3. Busca en Nominatim con filtro `countrycodes=es`
4. Añade automáticamente ", España" a la query
5. Muestra máximo 8 resultados

### Búsqueda por Código Postal:
1. Usuario escribe 5 dígitos
2. Espera 500ms (debounce)
3. Valida formato español
4. Consulta Zippopotam `/es/{codigo}`
5. Autocompleta municipio y provincia

## 🚀 Mejoras Futuras

Si necesitas ampliar a otros países:
1. Modifica `GEOCODING_CONFIG.COUNTRY_CODE`
2. Actualiza `buildPostalCodeUrl()` con lógica condicional
3. Añade validadores por país en `isValidPostalCode()`

## 📝 Ejemplo Completo

\`\`\`typescript
import { 
  GEOCODING_CONFIG,
  buildNominatimSearchUrl,
  isValidSpanishPostalCode 
} from "@/lib/geocoding-config"

// Buscar dirección
const url = buildNominatimSearchUrl("Calle Mayor Madrid")
const response = await fetch(url, { 
  headers: getNominatimHeaders() 
})

// Validar CP
if (isValidSpanishPostalCode("28013")) {
  // Código válido
}
\`\`\`

## ⚠️ Límites de Rate

**Nominatim** (OpenStreetMap):
- Máximo 1 petición por segundo
- Usar User-Agent identificativo
- Respetar debounce de 800ms

**Zippopotam**:
- Sin límite estricto
- Debounce de 500ms recomendado

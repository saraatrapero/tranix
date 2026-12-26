# Fix: Multiple GoTrueClient Instances

## Problema Identificado

Se estaban creando múltiples instancias de `GoTrueClient` (el cliente de autenticación de Supabase) en el mismo contexto, generando el warning:

\`\`\`
Multiple GoTrueClient instances detected in the same browser context. 
It is not an error, but this should be avoided as it may produce 
undefined behavior when used concurrently under the same storage key.
\`\`\`

## Causas

1. **Múltiples funciones de creación de clientes** sin singleton pattern en `lib/supabase/server.ts`:
   - `createServerClient()`
   - `createAuthClient()`
   - `createClient()`
   - `createAdminClient()`

2. **StorageKey diferente por defecto**: Cada instancia de Supabase usa una storage key basada en el project ID (ej: `sb-xutpyngsbxsauhyprxtn-auth-token`), pero cuando se crean múltiples clientes, pueden usar keys diferentes.

3. **Cliente del browser** sin storageKey consistente en `lib/supabase/client.ts`

4. **Middleware** creando instancias en cada request sin storageKey consistente

## Solución Implementada

### 1. Singleton Pattern con `globalThis` en Server (`lib/supabase/server.ts`)

Cada función de creación de cliente ahora mantiene una instancia singleton **usando `globalThis`** para garantizar persistencia entre módulos y hot-reloads:

\`\`\`typescript
// Usar globalThis para singletons verdaderos que persisten entre módulos
const globalForSupabase = globalThis as unknown as {
  serverClientInstance?: ReturnType<typeof createSupabaseServerClient>
  authClientInstance?: ReturnType<typeof createSupabaseServerClient>
  generalClientInstance?: ReturnType<typeof createSupabaseServerClient>
  adminClient?: ReturnType<typeof createSupabaseClient>
}

export function createServerClient() {
  // Reutilizar instancia guardada en globalThis
  if (globalForSupabase.serverClientInstance) {
    return globalForSupabase.serverClientInstance
  }
  // ... crear y guardar en globalForSupabase
}
\`\`\`

**¿Por qué `globalThis`?**
- Las variables de módulo (`let` en el scope del módulo) se pueden resetear entre imports
- `globalThis` garantiza que el singleton persiste entre todos los módulos y requests
- Funciona en desarrollo (con hot-reload) y producción

### 2. StorageKey Consistente + Storage Desactivado en Admin Client

**Clientes con autenticación de usuario** usan `storageKey: 'sb-auth-token'`:

\`\`\`typescript
createSupabaseServerClient(url, key, {
  // ...
  auth: {
    storageKey: 'sb-auth-token', // ✅ Clave consistente
    flowType: 'pkce',
  },
})
\`\`\`

**Admin client** desactiva storage (no necesita gestionar sesiones):

\`\`\`typescript
createSupabaseClient(url, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    storage: undefined, // ✅ Sin storage = sin GoTrueClient storage instance
  },
})
\`\`\`

Esto se aplicó en:
- ✅ `lib/supabase/server.ts` - `createServerClient()`, `createAuthClient()`, `createClient()` usan storageKey
- ✅ `lib/supabase/server.ts` - `createAdminClient()` desactiva storage
- ✅ `lib/supabase/client.ts` (cliente del browser) usa storageKey
- ✅ `lib/supabase/middleware.ts` (middleware de autenticación) usa storageKey

### 3. Función de Utilidad para Reset

Agregada en `lib/supabase/server.ts`:

\`\`\`typescript
/**
 * Resetea todos los singletons de clientes Supabase.
 * Útil en desarrollo o testing cuando necesitas crear clientes frescos.
 */
export function resetSupabaseClients(): void {
  serverClientInstance = null
  authClientInstance = null
  generalClientInstance = null
  adminClient = null
}
\`\`\`

## Beneficios

1. **Sin warnings de múltiples instancias** ✅
2. **Mejor performance**: Reutilización de conexiones
3. **Consistencia**: Todas las partes de la app usan la misma storage key
4. **Menos overhead de memoria**: Un cliente por tipo en lugar de múltiples instancias

## Comportamiento por Tipo de Cliente

### `createServerClient()`
- Respeta `NEXT_PUBLIC_USE_SUPABASE_TABLES`
- Devuelve `null` si no debe usar Supabase
- Singleton por proceso Node.js

### `createAuthClient()`
- **Siempre** usa Supabase (ignora `NEXT_PUBLIC_USE_SUPABASE_TABLES`)
- Específico para autenticación
- Singleton por proceso Node.js

### `createClient()`
- Cliente general para server components
- Singleton por proceso Node.js

### `createAdminClient()`
- Usa `SUPABASE_SERVICE_ROLE_KEY`
- Bypassa RLS (Row Level Security)
- **Storage desactivado** (no necesita gestionar sesiones de usuario)
- Singleton global compartido entre requests

### Browser Client (`lib/supabase/client.ts`)
- Singleton global con init promise en `window`
- Previene race conditions entre code-splitting chunks
- Una sola instancia por sesión del browser

## Verificación

Después de este fix, **no deberías ver más warnings** sobre múltiples instancias de GoTrueClient en los logs.

Los logs ahora solo mostrarán información útil:
- `[Sidebar] Checking access for "Dashboard":`
- `[SERVER] [getUsuarioActual] Roles cargados:`
- `[createAdminClient] Creating admin client with URL:`

## Testing

1. Reinicia el servidor de desarrollo:
   \`\`\`bash
   npm run dev
   \`\`\`

2. Abre la consola del browser y verifica que no aparezcan warnings de `GoTrueClient`

3. Navega por la aplicación y confirma que la autenticación funciona correctamente

## Notas Importantes

- **`globalThis` vs variables de módulo**: Usamos `globalThis` porque las variables de módulo pueden resetearse entre imports. `globalThis` garantiza persistencia verdadera
- Los singletons persisten durante el ciclo de vida del proceso Node.js
- En desarrollo, persisten incluso con hot-reload de Next.js
- En producción (Vercel), cada worker tendrá sus propias instancias singleton (aisladas por proceso)
- La función `resetSupabaseClients()` es solo para desarrollo/testing, **no es necesaria en producción**

## Solución Detallada del Problema

El error inicial indicaba "Multiple GoTrueClient instances" porque:

1. **Cada módulo que importaba** `createAdminClient()` potencialmente creaba una nueva instancia
2. **Variables de módulo locales** (`let adminClient = null`) se reseteaban entre diferentes imports
3. **Sin storageKey consistente**, cada instancia usaba keys basadas en project ID
4. **Admin client con storage activo** creaba instancia de GoTrueClient innecesaria

Con `globalThis` + storage optimizado:
- ✅ Una sola instancia por tipo de cliente en todo el proceso
- ✅ Compartida entre todos los módulos que la importen
- ✅ Persiste entre hot-reloads en desarrollo
- ✅ StorageKey consistente ('sb-auth-token') en clientes con autenticación de usuario
- ✅ Admin client sin storage (no necesita GoTrueClient storage instance)

## Referencias

- [Supabase SSR Docs](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [GoTrueClient Storage](https://supabase.com/docs/reference/javascript/auth-api)

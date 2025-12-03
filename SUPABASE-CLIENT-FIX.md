# Fix: Multiple GoTrueClient Instances

## Problema Identificado

Se estaban creando múltiples instancias de `GoTrueClient` (el cliente de autenticación de Supabase) en el mismo contexto, generando el warning:

```
Multiple GoTrueClient instances detected in the same browser context. 
It is not an error, but this should be avoided as it may produce 
undefined behavior when used concurrently under the same storage key.
```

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

### 1. Singleton Pattern en Server (`lib/supabase/server.ts`)

Cada función de creación de cliente ahora mantiene una instancia singleton:

```typescript
// Singletons
let serverClientInstance: ReturnType<typeof createSupabaseServerClient> | null = null
let authClientInstance: ReturnType<typeof createSupabaseServerClient> | null = null
let generalClientInstance: ReturnType<typeof createSupabaseServerClient> | null = null
let adminClient: ReturnType<typeof createSupabaseClient> | null = null

export function createServerClient() {
  if (serverClientInstance) {
    return serverClientInstance
  }
  // ... crear y guardar instancia
}
```

### 2. StorageKey Consistente

**Todos los clientes** ahora usan la misma `storageKey: 'sb-auth-token'`:

```typescript
createSupabaseServerClient(url, key, {
  // ...
  auth: {
    storageKey: 'sb-auth-token', // ✅ Clave consistente
    flowType: 'pkce',
  },
})
```

Esto se aplicó en:
- ✅ `lib/supabase/server.ts` (todas las funciones)
- ✅ `lib/supabase/client.ts` (cliente del browser)
- ✅ `lib/supabase/middleware.ts` (middleware de autenticación)

### 3. Función de Utilidad para Reset

Agregada en `lib/supabase/server.ts`:

```typescript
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
```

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
   ```bash
   npm run dev
   ```

2. Abre la consola del browser y verifica que no aparezcan warnings de `GoTrueClient`

3. Navega por la aplicación y confirma que la autenticación funciona correctamente

## Notas Importantes

- Los singletons en Node.js persisten durante el ciclo de vida del proceso, pero Next.js puede reiniciar el servidor en desarrollo cuando detecta cambios
- En producción, cada worker de Vercel tendrá sus propias instancias singleton
- La función `resetSupabaseClients()` es solo para desarrollo/testing, **no es necesaria en producción**

## Referencias

- [Supabase SSR Docs](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [GoTrueClient Storage](https://supabase.com/docs/reference/javascript/auth-api)

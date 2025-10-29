# Instrucciones para Agentes AI en este repo

Estas reglas te hacen productivo rápidamente en este proyecto (Next.js App Router + Supabase) y evitan errores comunes.

## Arquitectura y flujo de datos
- App Router: las páginas viven en `app/**` y la UI en `components/**` (Tailwind, Radix UI). Ej.: dashboard en `app/page.tsx` y `components/**`.
- Acceso a datos con “doble modo”:
  - Modo Supabase activado si `NEXT_PUBLIC_USE_SUPABASE_TABLES=true` → usa helpers en `lib/supabase/server.ts` y queries en acciones/DB.
  - Modo demo (sin Supabase) → usa el store en memoria `lib/mock-data-store.ts` con los mismos modelos básicos (artículos, clientes, reservas, etc.).
- Capa de datos principal: `lib/database.ts` y acciones en `app/actions/**`. Sigue siempre el patrón “si Supabase falla/está desactivado, usa mockStore”.
- API Routes en `app/api/**` para tareas puntuales (p.ej. bootstrap admin en `app/api/setup-admin/route.ts`).
- Middleware `middleware.ts` refresca sesión Supabase (SSR) y gestiona cookies.

## Integraciones clave
- Supabase SSR/Browser: helpers en `lib/supabase/server.ts` y `utils/supabase/client.ts`.
  - Server: `createServerClient()`, `createAdminClient()` (usa `SUPABASE_SERVICE_ROLE_KEY` para Storage/escrituras admin) y `shouldUseSupabase()`.
  - Cliente: `utils/supabase/client.ts` expone `createClient()` para componentes "use client".
- Storage: bucket `imagenes`; subida/borrado en `app/actions/upload-actions.ts` (sube y devuelve `publicUrl`).
- Invalidación de caché: tras mutaciones, usa `revalidatePath()` (ej. en `articulos-actions.ts`).

## Variables de entorno (prod y dev)
- Usa SIEMPRE los nombres estándar de Next para exponer al cliente:
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - Server-only: `SUPABASE_SERVICE_ROLE_KEY`, opcionalmente `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- Toggle de datos: `NEXT_PUBLIC_USE_SUPABASE_TABLES=true` activa Supabase; si falta o es `false`, todo cae en mock.
- Nota: `INSTRUCCIONES-VARIABLES.md` documenta que variables antiguas con prefijo `SUPABASE_*` no se exponen al cliente.

## Flujos de desarrollador
- Scripts: `npm run dev` (Next 15), `npm run build`, `npm start`, `npm run lint` (ESLint puede ignorarse en build según `next.config.mjs`). Hay `pnpm-lock.yaml`: se recomienda pnpm pero puedes usar npm.
- Setup de datos: correr SQL en `scripts/` en orden (ver `SETUP.md`). Bucket `imagenes` debe existir y ser público.
- Bootstrap admin: `GET /api/setup-admin` crea/actualiza `admin@empresa.com` con `admin123` y hace `upsert` en `profiles`.

## Patrones del proyecto a replicar
- Acceso a datos con fallback:
  - Server: `if (!shouldUseSupabase()) return mockStore.*();` si Supabase no está configurado.
  - Al capturar errores de Supabase, trata `isTableNotFoundError` como "usa mock" (ver `articulos-actions.ts`).
- Retornos de acciones: `{ success: boolean, data?: T, error?: string }` y siempre `revalidatePath()` tras cambios de estado.
- Storage: devolver `publicUrl` y guardar también la `path` interna para poder borrar.
- Casos de uso de artículos: crear artículo genera `codigo` prefijado y, si hay entidades físicas, inserta en `entidades_articulos`.
- Albaranes por pedido: cada pedido auto-crea 2 albaranes (tipo `entrega` y `recogida`) con `crearAlbaranesPedido()` en `albaranes-actions.ts`.
## Ejemplos a consultar
- Crear artículo en `app/actions/articulos-actions.ts` (admin client + fallback + revalidate).
- Lecturas con filtro: `getArticulos({ categoria, search })` construye `.or(...ilike...)` y cae a mock si la tabla no existe.
- Subida de imagen: `uploadImage(formData)` genera nombre único, sube a `imagenes/` y devuelve `publicUrl`.

## Pitfalls
- No uses el cliente de navegador en Server Components: usa `createServerClient()`.
- Asegura `NEXT_PUBLIC_*` para todo lo que use el cliente; de lo contrario verás "Invalid API key" en el navegador.
- `next.config.mjs` ignora errores de TS/ESLint en build: no asumas que el tipado previene errores en runtime.

## Dónde tocar qué
- Nuevas entidades de dominio: crea acciones en `app/actions/<dominio>-actions.ts` siguiendo el dual-mode y revalidación.
- Consultas compartidas o utilidades: `lib/**`.
- UI y formularios: `components/**` (usa `react-hook-form` y `zod` si ya están presentes).

Si algo no está claro (p. ej., tablas exactas o políticas RLS), revisa `scripts/*.sql` y `SETUP.md`. Comparte dudas para afinar estas reglas.

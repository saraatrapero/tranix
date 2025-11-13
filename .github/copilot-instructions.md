 # Instrucciones rápidas para agentes AI

 Breve: este repo es una aplicación Next.js (App Router) que puede usar Supabase en producción o un mock en memoria en modo demo. Las decisiones clave (autenticación, acceso a datos, generación de PDFs y uploads) están centralizadas y siguen patrones repetibles.

 - **Estructura principal**: `app/` (páginas y API routes), `components/` (UI), `app/actions/` (mutaciones/queries por dominio), `lib/` (helpers: `database.ts`, `supabase/`, `mock-data-store.ts`).

 - **Modo dual de datos**: controla con `NEXT_PUBLIC_USE_SUPABASE_TABLES`. En server code use `lib/supabase/server.ts` (`createServerClient()`, `createAdminClient()`, `shouldUseSupabase()`) y en cliente `utils/supabase/client.ts` (`createClient()`). Fallback pattern: `if (!shouldUseSupabase()) return mockStore.*()` y tratar `isTableNotFoundError` como señal para caer a mock. Ejemplo: `app/actions/articulos-actions.ts`.

 - **Autenticación**: cookie-based (no Supabase Auth). Ver `middleware.ts` y rutas de login en `app/login-simple/`. Cookie: `user_session`. Roles: `admin`, `empleado`, `conductor`. `DEVELOPMENT_MODE = true` bypass auth (útil en dev).

 - **Patrones de acciones**: todas las acciones devuelven `{ success: boolean, data?: T, error?: string }`. Tras mutaciones, ejecutar `revalidatePath()` para invalidar caché/SSR (ver `articulos-actions.ts`).

 - **Storage**: bucket `imagenes`. Subidas en `app/actions/upload-actions.ts` — devolver siempre `publicUrl` y guardar `path` interno para borrados posteriores.

 - **PDFs y firma digital**: albaranes se generan en `app/api/albaranes/[id]/pdf/route.ts` con `pdf-lib` y deben excluir información económica (solo código/nombre/cantidad). Firmas: `components/facturacion/signature-modal.tsx` y la ruta pública `/facturacion/albaran/firmar/[id]` usan `react-signature-canvas` y guardan `{ firma: dataURL, nombre, dni }`.

 - **Flujo de desarrollador**: recomendado `pnpm` (hay `pnpm-lock.yaml`), pero `npm` funciona. Comandos habituales:
   - `npm run dev` (Next 15)
   - `npm run build`
   - `npm start`
   - `npm run lint`
 Reiniciar el servidor dev tras cambios en `app/api/*` para que Next recargue routes.

 - **Base de datos & bootstrap**: scripts SQL en `scripts/` — ejecutar en orden (ver `SETUP.md`): `00-setup-database.sql`, luego `18-create-config-tables.sql`, luego `02-seed-data.sql`, etc. Para crear admin inicial usar `GET /api/setup-admin` o `scripts/003_setup_admin_user.sql`.

 - **Dónde tocar**: para añadir un dominio nuevo, crea `app/actions/<dominio>-actions.ts` siguiendo el patrón dual-mode + `revalidatePath()`. Para UI: `components/**`. Para utilidades compartidas: `lib/**`.

 - **Precauciones inmediatas**:
   - No usar el cliente de Supabase en Server Components; usar `createServerClient()`.
   - Asegurar `NEXT_PUBLIC_*` para variables accesibles desde el browser.
   - `next.config.mjs` puede omitir errores TS/ESLint en build; verifica runtime.

 Ejemplos para revisar rápido: `app/actions/articulos-actions.ts`, `lib/supabase/server.ts`, `lib/mock-data-store.ts`, `app/api/albaranes/[id]/pdf/route.ts`, `middleware.ts`, `app/actions/upload-actions.ts`.

 ¿Quieres que ajuste el tono (más breve o con más ejemplos de código) o que añada una checklist para PRs/commits?

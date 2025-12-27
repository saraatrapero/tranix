# Tranix - AI Agent Instructions

Next.js 15 App Router application for rental equipment management with dual-mode data access (Supabase or in-memory mock).

## Architecture & Data Flow

**Dual-mode data system**: Toggle with `NEXT_PUBLIC_USE_SUPABASE_TABLES`
- **Production**: Supabase (PostgreSQL + Storage)
- **Demo/Dev**: In-memory mock (`lib/mock-data-store.ts`)

**Data access pattern** (reference: `app/actions/articulos-actions.ts`):
\`\`\`typescript
if (!shouldUseSupabase()) return { success: true, data: mockStore.get() }
const supabase = createServerClient()
if (!supabase) return mockStore fallback
try {
  const { data, error } = await supabase.from("table").select()
  if (isTableNotFoundError(error)) return mockStore fallback
  return { success: true, data }
} catch { return mockStore fallback }
\`\`\`

**Server vs Client Supabase**:
- Server: `lib/supabase/server.ts` → `createServerClient()`, `createAdminClient()`
- Client: `utils/supabase/client.ts` → `createClient()`
- ⚠️ Never use client in Server Components - causes singleton conflicts

## Authentication

**Cookie-based (NOT Supabase Auth)**: `user_session` cookie
- Login: `app/login-simple/` (main entry)
- Middleware: `middleware.ts` validates session (7-day expiry)
- Roles: `admin`, `empleado`, `conductor`
- Dev bypass: `DEVELOPMENT_MODE=true`

## Server Actions Pattern

All actions return `{ success: boolean, data?: T, error?: string }`:
\`\`\`typescript
export async function updateArticulo(id: string, formData) {
  // ...mutation
  revalidatePath("/articulos")  // ⚠️ CRITICAL: Invalidate cache
  revalidatePath(`/articulos/${id}`)
  return { success: true, data }
}
\`\`\`

## Storage & Uploads

**Bucket**: `imagenes` (public in Supabase)
**Pattern** (`app/actions/upload-actions.ts`):
- Returns `{ publicUrl, path }`
- Store `path` for deletions, `publicUrl` for display
- Arrays in `articulos.imagenes` (JSONB)

## PDFs & Digital Signatures

**Albaranes**: `app/api/albaranes/[id]/pdf/route.ts` (uses `pdf-lib`)
- ⚠️ NO economic data (only code/name/quantity)
- Signatures: `react-signature-canvas` → public route `/facturacion/albaran/firmar/[id]`
- Data: `{ firma: dataURL, nombre, dni }`

## UI Components (Radix UI)

**Z-index hierarchy** (Portal-based):
\`\`\`
z-[10000] → Toasts (always top)
z-[9999]  → Dropdowns, Popovers, Selects, Dialogs
z-[9998]  → Modal overlays
\`\`\`

⚠️ **NEVER** add `overflow-hidden` to Cards with dropdowns - breaks Portal rendering
✅ Use `overflow-x-auto overflow-y-visible` for tables

**Form patterns** (see `components/articulos/nuevo-articulo-form.tsx`):
\`\`\`typescript
const datosInicialCargados = useRef(false)  // Prevent re-init on prop changes
useEffect(() => {
  if (isEditing && articulo && !datosInicialCargados.current) {
    datosInicialCargados.current = true
    // Load initial data once
  }
}, [isEditing, articulo])
\`\`\`

## Development Workflow

\`\`\`powershell
npm run dev              # Next.js 15 dev server
npm run build            # Production build
npm run lint             # ESLint check
\`\`\`

**Database setup** (Supabase SQL Editor, in order):
1. `scripts/00-setup-database.sql` - Tables + RLS
2. `scripts/02-seed-data.sql` - Sample data
3. Admin user: `GET /api/setup-admin` or `scripts/003_setup_admin_user.sql`

⚠️ Restart dev server after `app/api/*` changes

## File Structure

\`\`\`
app/
  actions/           # Server actions by domain
  api/              # Route handlers (PDFs, setup)
  [feature]/        # Feature pages
components/
  ui/               # Radix UI wrappers (z-index configured)
  [feature]/        # Feature components
lib/
  supabase/         # Client utilities
  mock-data-store.ts # Fallback data
  validations/      # Zod schemas
scripts/            # SQL migrations (numbered)
\`\`\`

## Common Pitfalls

1. ❌ Supabase client in Server Components → ✅ Use `createServerClient()`
2. ❌ Forget `revalidatePath()` → ✅ Always call after mutations
3. ❌ `overflow-hidden` on Cards with dropdowns → ✅ Move to inner containers only
4. ❌ `useEffect` with `articulo` dependency → ✅ Use `useRef` flag for one-time init
5. ❌ Missing `shouldUseSupabase()` check → ✅ Handle both modes
6. ❌ Catch `isTableNotFoundError` → ✅ Fallback to mock gracefully
7. ❌ Missing `NEXT_PUBLIC_*` prefix → ✅ Required for client-side env vars

## Domain Context

**Business**: Equipment rental company
- **Artículos**: Inventory (stock tracking, multi-modal pricing)
- **Reservas**: Bookings/rentals (date ranges)
- **Pedidos**: Orders/fulfillment
- **Albaranes**: Delivery notes (NO pricing)
- **Facturas**: Invoices (WITH pricing)
- **Clientes**: Customers (particular/empresa/autonomo)

**Pricing**: JSONB `precios` field - metro/hora/dia/evento/mes with active flags

## Quick Reference Files

- Dual-mode pattern: `app/actions/articulos-actions.ts`
- Supabase setup: `lib/supabase/server.ts`
- Mock data: `lib/mock-data-store.ts`
- PDF generation: `app/api/albaranes/[id]/pdf/route.ts`
- Auth flow: `middleware.ts`, `app/login-simple/`
- Upload pattern: `app/actions/upload-actions.ts`
- Form pattern: `components/articulos/nuevo-articulo-form.tsx`
- Z-index: `components/ui/select.tsx`, `components/ui/dropdown-menu.tsx`

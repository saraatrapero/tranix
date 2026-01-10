// Reexporta el helper centralizado. Note: `createClient` is async — callers
// should `await createClient()` when used in client-side handlers.
export { createClient } from '../../lib/supabase/client'

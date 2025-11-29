// Legacy compatibility file — do not instantiate a new Supabase client here.
// Re-export the centralized client creator to avoid duplicate GoTrueClient instances.
export { createClient as createSupabaseClient } from './supabase/client'

// NOTE: Prefer importing from `@/utils/supabase/client` which re-exports
// the singleton `createClient` implementation.

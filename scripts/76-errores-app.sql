-- Errores del servidor de la app, para revisarlos en Administración → Seguridad.
-- Ejecutar una vez en el SQL Editor de Supabase. Sin la tabla, los errores solo van al registro de Vercel.
CREATE TABLE IF NOT EXISTS errores_app (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  origen     TEXT,
  mensaje    TEXT NOT NULL,
  detalle    JSONB,
  ruta       TEXT,
  veces      INTEGER NOT NULL DEFAULT 1,
  revisado   BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_errores_app_fecha ON errores_app (creado_en DESC);
ALTER TABLE errores_app ENABLE ROW LEVEL SECURITY;

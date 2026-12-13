-- Avisos para conductores (p. ej. el cliente pide otra vez la firma porque el enlace ha caducado)
-- Ejecutar una vez en el SQL Editor de Supabase.
CREATE TABLE IF NOT EXISTS avisos_conductor (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  albaran_id UUID,
  conductor_id TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'firma_caducada',
  mensaje TEXT NOT NULL,
  leido BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_avisos_conductor ON avisos_conductor(conductor_id, leido, created_at DESC);
ALTER TABLE avisos_conductor ENABLE ROW LEVEL SECURITY;

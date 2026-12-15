-- Evidencias de firma de albaranes: cronología encadenada con SHA-256 (cada evento incluye el hash del anterior).
-- Ejecutar una vez en Supabase (SQL Editor). Sin esta tabla la firma funciona igual, pero no se generan evidencias.

CREATE TABLE IF NOT EXISTS firma_eventos (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  albaran_id  UUID NOT NULL,
  seq         INTEGER NOT NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tipo        TEXT NOT NULL,   -- enlace_emitido | enlace_abierto | consentimiento_aceptado | firma_registrada | expediente_completado | email_enviado
  actor       TEXT,            -- nombre del firmante, usuario o "sistema"
  ip          TEXT,
  user_agent  TEXT,
  datos       JSONB,
  hash_prev   TEXT,
  hash        TEXT NOT NULL,
  UNIQUE (albaran_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_firma_eventos_albaran ON firma_eventos (albaran_id, seq);
ALTER TABLE firma_eventos ENABLE ROW LEVEL SECURITY;

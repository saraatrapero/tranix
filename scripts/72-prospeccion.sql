-- Prospección: marca qué eventos y organizadores se han contactado.
-- Los eventos y organizadores vienen de data/prospeccion/*.json (los actualiza la tarea semanal).
-- Ejecutar una vez en el SQL Editor de Supabase.

CREATE TABLE IF NOT EXISTS prospeccion_contactos (
  tipo TEXT NOT NULL,              -- evento | organizacion
  ref_id TEXT NOT NULL,            -- id del registro en data/prospeccion/*.json
  contactado DATE NOT NULL DEFAULT CURRENT_DATE,
  usuario TEXT,
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (tipo, ref_id)
);

CREATE TABLE IF NOT EXISTS prospeccion_plantilla (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  asunto TEXT,
  cuerpo TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Solo el servidor (service role) accede a estas tablas
ALTER TABLE prospeccion_contactos ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospeccion_plantilla ENABLE ROW LEVEL SECURITY;

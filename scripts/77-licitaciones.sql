-- Licitaciones: resumen de pliegos, estado de cada una y datos comunes de la empresa.
-- Crea dos tablas nuevas; no modifica ni borra nada de lo que ya existe.
-- Ejecutar una vez en el SQL Editor de Supabase.

CREATE TABLE IF NOT EXISTS licitaciones (
  id TEXT PRIMARY KEY,             -- id de data/licitaciones/licitaciones.json o el generado al leer un pliego
  datos JSONB,                     -- datos y resumen; vacío si solo se ha cambiado el estado
  estado TEXT NOT NULL DEFAULT 'nueva'
    CHECK (estado IN ('nueva', 'interesa', 'preparando', 'presentada', 'ganada', 'perdida', 'descartada')),
  notas TEXT,
  usuario TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS licitaciones_empresa (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  datos JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Solo el servidor (service role) accede a estas tablas
ALTER TABLE licitaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE licitaciones_empresa ENABLE ROW LEVEL SECURITY;

-- QR por unidad: registro de qué unidad (caseta, WC, valla…) se entrega o recoge en cada albarán.
-- Ejecutar una vez en el SQL Editor de Supabase.
CREATE TABLE IF NOT EXISTS albaran_unidades (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  albaran_id      UUID NOT NULL,
  entidad_id      UUID NOT NULL REFERENCES entidades_articulos(id) ON DELETE CASCADE,
  accion          TEXT NOT NULL,             -- entrega | recogida
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  usuario_id      UUID,
  usuario_nombre  TEXT,
  UNIQUE (albaran_id, entidad_id, accion)
);
CREATE INDEX IF NOT EXISTS idx_albaran_unidades_entidad ON albaran_unidades (entidad_id, creado_en DESC);
ALTER TABLE albaran_unidades ENABLE ROW LEVEL SECURITY;

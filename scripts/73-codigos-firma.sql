-- Código de acceso por móvil para leer y firmar presupuestos y albaranes, y evidencias de firma de presupuestos.
-- Ejecutar una vez en el SQL Editor de Supabase (después de 67-firma-eventos.sql).

-- 1) Códigos de un solo uso enviados al móvil del cliente (se guarda solo la huella del código, nunca el código)
CREATE TABLE IF NOT EXISTS firma_codigos (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  documento     TEXT NOT NULL,          -- albaran | presupuesto_pedido | presupuesto_reserva
  ref_id        UUID NOT NULL,          -- id del albarán, pedido o reserva
  codigo_hash   TEXT NOT NULL,
  telefono      TEXT,
  creado_por    TEXT,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  caduca_en     TIMESTAMPTZ NOT NULL,
  intentos      INTEGER NOT NULL DEFAULT 0,
  verificado_en TIMESTAMPTZ,
  anulado       BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_firma_codigos_ref ON firma_codigos (documento, ref_id, creado_en DESC);
ALTER TABLE firma_codigos ENABLE ROW LEVEL SECURITY;

-- 2) La cronología de evidencias sirve ahora también para presupuestos
ALTER TABLE firma_eventos ADD COLUMN IF NOT EXISTS documento TEXT NOT NULL DEFAULT 'albaran';
ALTER TABLE firma_eventos DROP CONSTRAINT IF EXISTS firma_eventos_albaran_id_seq_key;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'firma_eventos_doc_ref_seq_key') THEN
    ALTER TABLE firma_eventos ADD CONSTRAINT firma_eventos_doc_ref_seq_key UNIQUE (documento, albaran_id, seq);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_firma_eventos_doc ON firma_eventos (documento, albaran_id, seq);

-- Enlace de muchas-a-muchas entre facturas y albaranes
-- Permite agrupar varios albaranes en una factura

CREATE TABLE IF NOT EXISTS facturas_albaranes (
  factura_id UUID REFERENCES facturas(id) ON DELETE CASCADE,
  albaran_id UUID REFERENCES albaranes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (factura_id, albaran_id)
);

-- Un albarán solo puede estar vinculado a una factura
CREATE UNIQUE INDEX IF NOT EXISTS uq_facturas_albaranes_albaran ON facturas_albaranes(albaran_id);

-- RLS
ALTER TABLE facturas_albaranes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE tablename = 'facturas_albaranes' AND policyname = 'Permitir todo en facturas_albaranes'
  ) THEN
      CREATE POLICY "Permitir todo en facturas_albaranes" ON facturas_albaranes FOR ALL USING (true);
  END IF;
END $$;

-- Módulos extra: cobros, incidencias/fianzas, mantenimiento, seguimiento comercial y contratos
-- Ejecutar una vez en el SQL Editor de Supabase.

CREATE TABLE IF NOT EXISTS recordatorios_cobro (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID,
  canal TEXT NOT NULL,            -- email | whatsapp
  importe NUMERIC(12,2) DEFAULT 0,
  facturas INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID,
  cliente_id UUID,
  cliente_nombre TEXT,
  numero_pedido TEXT,
  articulo_id UUID,
  articulo_nombre TEXT,
  tipo TEXT NOT NULL DEFAULT 'roto',   -- roto | perdido | sucio | faltante | otro
  descripcion TEXT,
  coste NUMERIC(12,2) DEFAULT 0,
  cargo_cliente BOOLEAN DEFAULT false,
  estado TEXT NOT NULL DEFAULT 'abierta', -- abierta | cargada | resuelta
  fotos JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fianzas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID,
  numero_pedido TEXT,
  cliente_id UUID,
  cliente_nombre TEXT,
  importe NUMERIC(12,2) NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'retenida', -- retenida | devuelta | aplicada
  importe_aplicado NUMERIC(12,2) DEFAULT 0,
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mantenimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  articulo_id UUID,
  entidad_id UUID,
  articulo_nombre TEXT,
  codigo TEXT,
  tipo TEXT NOT NULL DEFAULT 'revision',  -- revision | reparacion | limpieza
  fecha_inicio DATE DEFAULT CURRENT_DATE,
  fecha_fin_prevista DATE,
  fecha_fin_real DATE,
  coste NUMERIC(12,2) DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'en_curso', -- en_curso | finalizado
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seguimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reserva_id UUID,
  canal TEXT,
  mensaje TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contratos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID UNIQUE,
  firmante TEXT,
  firma TEXT,                    -- imagen de la firma (data URL)
  firmado_en TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE recordatorios_cobro ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE fianzas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mantenimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE seguimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE contratos ENABLE ROW LEVEL SECURITY;

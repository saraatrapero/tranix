-- Tabla para categorías de artículos
CREATE TABLE IF NOT EXISTS categorias_articulos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre TEXT NOT NULL,
  valor TEXT NOT NULL UNIQUE,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla para tipos de transporte
CREATE TABLE IF NOT EXISTS tipos_transporte (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre TEXT NOT NULL,
  valor TEXT NOT NULL UNIQUE,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla para estados de pedido
CREATE TABLE IF NOT EXISTS estados_pedido (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre TEXT NOT NULL,
  valor TEXT NOT NULL UNIQUE,
  activo BOOLEAN DEFAULT true,
  orden INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla para tipos de albarán
CREATE TABLE IF NOT EXISTS tipos_albaran (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre TEXT NOT NULL,
  valor TEXT NOT NULL UNIQUE,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insertar categorías por defecto
INSERT INTO categorias_articulos (nombre, valor, activo) VALUES
  ('Mobiliario', 'mobiliario', true),
  ('Iluminación', 'iluminacion', true),
  ('Sonido', 'sonido', true),
  ('Decoración', 'decoracion', true),
  ('Catering', 'catering', true),
  ('Tecnología', 'tecnologia', true)
ON CONFLICT (valor) DO NOTHING;

-- Insertar tipos de transporte por defecto
INSERT INTO tipos_transporte (nombre, valor, activo) VALUES
  ('Furgoneta', 'furgoneta', true),
  ('Camión', 'camion', true),
  ('Tráiler', 'trailer', true)
ON CONFLICT (valor) DO NOTHING;

-- Insertar estados de pedido por defecto
INSERT INTO estados_pedido (nombre, valor, activo, orden) VALUES
  ('Pendiente', 'pendiente', true, 1),
  ('Pendiente de Pago', 'pendiente_pago_anticipado', true, 2),
  ('Confirmado', 'confirmado', true, 3),
  ('En Servicio', 'en_servicio', true, 4),
  ('Completado', 'completado', true, 5),
  ('Cancelado', 'cancelado', true, 6)
ON CONFLICT (valor) DO NOTHING;

-- Insertar tipos de albarán por defecto
INSERT INTO tipos_albaran (nombre, valor, activo) VALUES
  ('Entrega', 'entrega', true),
  ('Recogida', 'recogida', true)
ON CONFLICT (valor) DO NOTHING;

-- Habilitar RLS
ALTER TABLE categorias_articulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_transporte ENABLE ROW LEVEL SECURITY;
ALTER TABLE estados_pedido ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_albaran ENABLE ROW LEVEL SECURITY;

-- Políticas RLS (permitir todo si está autenticado)
CREATE POLICY "Permitir lectura categorias" ON categorias_articulos FOR SELECT USING (true);
CREATE POLICY "Permitir escritura categorias" ON categorias_articulos FOR ALL USING (true);

CREATE POLICY "Permitir lectura transportes" ON tipos_transporte FOR SELECT USING (true);
CREATE POLICY "Permitir escritura transportes" ON tipos_transporte FOR ALL USING (true);

CREATE POLICY "Permitir lectura estados" ON estados_pedido FOR SELECT USING (true);
CREATE POLICY "Permitir escritura estados" ON estados_pedido FOR ALL USING (true);

CREATE POLICY "Permitir lectura tipos albaran" ON tipos_albaran FOR SELECT USING (true);
CREATE POLICY "Permitir escritura tipos albaran" ON tipos_albaran FOR ALL USING (true);

-- Añadir columnas de configuración de empresa a la tabla de configuración
-- Si no existe la tabla, crearla

CREATE TABLE IF NOT EXISTS configuracion_empresa (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre_empresa TEXT DEFAULT 'Mi Empresa',
  logo_url TEXT,
  nif TEXT,
  direccion TEXT,
  telefono TEXT,
  email TEXT,
  web TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insertar registro por defecto si no existe
INSERT INTO configuracion_empresa (nombre_empresa)
SELECT 'Mi Empresa'
WHERE NOT EXISTS (SELECT 1 FROM configuracion_empresa LIMIT 1);

-- RLS policies
ALTER TABLE configuracion_empresa ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read configuracion_empresa" ON configuracion_empresa FOR SELECT USING (true);
CREATE POLICY "Allow update configuracion_empresa" ON configuracion_empresa FOR UPDATE USING (true);

-- Tabla de departamentos
CREATE TABLE IF NOT EXISTS departamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(100) NOT NULL UNIQUE,
  activo BOOLEAN NOT NULL DEFAULT true,
  creado_en TIMESTAMP DEFAULT now()
);

-- Permitir lectura a todos
ALTER TABLE departamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitir lectura" ON departamentos FOR SELECT USING (true);
-- Permitir escritura solo a admin
CREATE POLICY "Permitir escritura admin" ON departamentos FOR ALL USING (auth.role() = 'admin');

-- Script para crear la tabla de movimientos de artículos (ventas y bajas)
-- Ejecutar en Supabase SQL Editor

-- Tabla principal de movimientos
CREATE TABLE IF NOT EXISTS movimientos_articulos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  articulo_id UUID NOT NULL REFERENCES articulos(id) ON DELETE CASCADE,
  entidad_id UUID REFERENCES entidades_articulos(id) ON DELETE SET NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('venta', 'baja', 'perdida', 'donacion', 'rotura')),
  cantidad INTEGER NOT NULL DEFAULT 1,
  precio_venta DECIMAL(10,2) DEFAULT 0,
  coste_original DECIMAL(10,2) DEFAULT 0,
  valor_residual DECIMAL(10,2) DEFAULT 0,
  beneficio_perdida DECIMAL(10,2) DEFAULT 0,
  motivo TEXT,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
  cliente_nombre VARCHAR(255),
  notas TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para consultas rápidas
CREATE INDEX IF NOT EXISTS idx_movimientos_articulo ON movimientos_articulos(articulo_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON movimientos_articulos(fecha);
CREATE INDEX IF NOT EXISTS idx_movimientos_tipo ON movimientos_articulos(tipo);
CREATE INDEX IF NOT EXISTS idx_movimientos_cliente ON movimientos_articulos(cliente_id);

-- Tabla de movimientos contables (si no existe)
CREATE TABLE IF NOT EXISTS movimientos_contables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('ingreso', 'gasto', 'ajuste')),
  concepto TEXT NOT NULL,
  importe DECIMAL(10,2) NOT NULL,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  referencia_tipo VARCHAR(50),
  referencia_id UUID,
  estado VARCHAR(20) DEFAULT 'registrado',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movcontables_fecha ON movimientos_contables(fecha);
CREATE INDEX IF NOT EXISTS idx_movcontables_tipo ON movimientos_contables(tipo);

-- Trigger para actualizar updated_at
CREATE OR REPLACE FUNCTION update_movimientos_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_movimientos_articulos_timestamp ON movimientos_articulos;
CREATE TRIGGER update_movimientos_articulos_timestamp
  BEFORE UPDATE ON movimientos_articulos
  FOR EACH ROW
  EXECUTE FUNCTION update_movimientos_timestamp();

DROP TRIGGER IF EXISTS update_movimientos_contables_timestamp ON movimientos_contables;
CREATE TRIGGER update_movimientos_contables_timestamp
  BEFORE UPDATE ON movimientos_contables
  FOR EACH ROW
  EXECUTE FUNCTION update_movimientos_timestamp();

-- RLS Policies
ALTER TABLE movimientos_articulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos_contables ENABLE ROW LEVEL SECURITY;

-- Políticas permisivas para usuarios autenticados
CREATE POLICY "Allow all for authenticated users on movimientos_articulos" 
  ON movimientos_articulos 
  FOR ALL 
  TO authenticated 
  USING (true) 
  WITH CHECK (true);

CREATE POLICY "Allow all for authenticated users on movimientos_contables" 
  ON movimientos_contables 
  FOR ALL 
  TO authenticated 
  USING (true) 
  WITH CHECK (true);

-- Políticas para service_role (backups, admin, etc.)
CREATE POLICY "Service role full access movimientos_articulos" 
  ON movimientos_articulos 
  FOR ALL 
  TO service_role 
  USING (true) 
  WITH CHECK (true);

CREATE POLICY "Service role full access movimientos_contables" 
  ON movimientos_contables 
  FOR ALL 
  TO service_role 
  USING (true) 
  WITH CHECK (true);

-- Vista para resumen de movimientos
CREATE OR REPLACE VIEW v_resumen_movimientos AS
SELECT 
  tipo,
  COUNT(*) as total_movimientos,
  SUM(cantidad) as total_unidades,
  SUM(precio_venta) as total_valor_venta,
  SUM(beneficio_perdida) as total_beneficio_perdida,
  DATE_TRUNC('month', fecha) as mes
FROM movimientos_articulos
GROUP BY tipo, DATE_TRUNC('month', fecha)
ORDER BY mes DESC, tipo;

-- Agregar columna amortizacion a articulos si no existe
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'articulos' AND column_name = 'amortizacion'
  ) THEN
    ALTER TABLE articulos ADD COLUMN amortizacion DECIMAL(10,2) DEFAULT 0;
  END IF;
END $$;

-- Comentarios para documentación
COMMENT ON TABLE movimientos_articulos IS 'Registro de ventas y bajas de artículos del inventario';
COMMENT ON COLUMN movimientos_articulos.tipo IS 'Tipo de movimiento: venta, baja, perdida, donacion, rotura';
COMMENT ON COLUMN movimientos_articulos.beneficio_perdida IS 'Diferencia entre precio_venta y valor_residual (positivo=beneficio, negativo=pérdida)';
COMMENT ON TABLE movimientos_contables IS 'Registro de movimientos contables asociados a operaciones';

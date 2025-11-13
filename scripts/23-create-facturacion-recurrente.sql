-- ================================================
-- 23 - CREAR FACTURACIÓN RECURRENTE (esqueleto)
-- ================================================
-- Este script crea la tabla básica para gestionar facturación recurrente
-- y una función ligera (segura) que lista las facturas recurrentes pendientes
-- para su procesamiento manual/cron. No crea facturas por sí sola: sirve como
-- punto de partida para implementar la lógica completa en producción.

-- Tabla de facturas recurrentes
CREATE TABLE IF NOT EXISTS facturas_recurrentes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
  descripcion TEXT,
  frecuencia TEXT, -- ejemplo: 'monthly', 'weekly', '30 days'. Puede usarse INTERVAL según prefieras
  next_run_date DATE,
  activo BOOLEAN DEFAULT true,
  datos JSONB DEFAULT '{}'::jsonb, -- payload con configuración (líneas, importes, artículos, etc.)
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Asegurar la extensión que provee gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Si la tabla ya existía en versiones previas sin la columna `next_run_date`, aseguramos su existencia
ALTER TABLE facturas_recurrentes
  ADD COLUMN IF NOT EXISTS next_run_date DATE;

CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_next_run ON facturas_recurrentes(next_run_date);

-- Función de ejemplo que devuelve las facturas recurrentes pendientes de procesar
-- (segura: sólo lista filas; no realiza mutaciones).
CREATE OR REPLACE FUNCTION listar_facturas_recurrentes_pendientes()
RETURNS TABLE(
  factura_recurrente_id UUID,
  cliente_id UUID,
  descripcion TEXT,
  next_run_date DATE,
  datos JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT id, cliente_id, descripcion, next_run_date, datos
  FROM facturas_recurrentes
  WHERE activo = true
    AND next_run_date <= now()::date
  ORDER BY next_run_date;
END;
$$ LANGUAGE plpgsql;

-- Comentario explicativo para el equipo
COMMENT ON TABLE facturas_recurrentes IS 'Tabla para configurar facturación recurrente. Requiere implementar la creación real de facturas en la función procesar_facturacion_recurrente() o en un proceso externo que consuma listar_facturas_recurrentes_pendientes()';

-- Mensaje de confirmación
SELECT
  '23 - Facturación recurrente: tabla y función base creadas' AS mensaje,
  (SELECT COUNT(*) FROM facturas_recurrentes) AS total_registros;

-- Script para limpiar y recrear políticas RLS de albaranes
-- Ejecutar si hay conflictos con políticas existentes

-- Eliminar políticas existentes si existen
DROP POLICY IF EXISTS "Permitir todo en albaranes" ON albaranes;
DROP POLICY IF EXISTS "Permitir todo en facturas" ON facturas;
DROP POLICY IF EXISTS "Permitir todo en lineas_factura" ON lineas_factura;
DROP POLICY IF EXISTS "Permitir todo en pagos" ON pagos;

-- Habilitar RLS (si no está habilitado)
ALTER TABLE albaranes ENABLE ROW LEVEL SECURITY;
ALTER TABLE facturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE lineas_factura ENABLE ROW LEVEL SECURITY;
ALTER TABLE pagos ENABLE ROW LEVEL SECURITY;

-- Recrear políticas
CREATE POLICY "Permitir todo en albaranes" ON albaranes FOR ALL USING (true);
CREATE POLICY "Permitir todo en facturas" ON facturas FOR ALL USING (true);
CREATE POLICY "Permitir todo en lineas_factura" ON lineas_factura FOR ALL USING (true);
CREATE POLICY "Permitir todo en pagos" ON pagos FOR ALL USING (true);

-- Mensaje de confirmación
DO $$
BEGIN
    RAISE NOTICE 'Políticas RLS de facturación recreadas exitosamente';
END $$;

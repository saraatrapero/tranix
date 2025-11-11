-- ================================================
-- SIMPLIFICACIÓN DEL SISTEMA DE EXTRAS
-- ================================================
-- Elimina tipos de extras antiguos y crea solo los 3 necesarios

-- Limpiar tipos de extras existentes
DELETE FROM tipos_extras;

-- Crear solo los 3 tipos de extras requeridos
INSERT INTO tipos_extras (id, nombre, descripcion, tipo_calculo, precio_base, activo)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Limpieza', 'Servicio de limpieza (cantidad y precio manual)', 'fijo', 0, true),
  ('22222222-2222-2222-2222-222222222222', 'Transporte de ida', 'Servicio de transporte de ida (precio manual)', 'fijo', 0, true),
  ('33333333-3333-3333-3333-333333333333', 'Transporte de vuelta', 'Servicio de transporte de vuelta (precio manual)', 'fijo', 0, true)
ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  descripcion = EXCLUDED.descripcion,
  tipo_calculo = EXCLUDED.tipo_calculo,
  precio_base = EXCLUDED.precio_base,
  activo = EXCLUDED.activo;

-- Mensaje de confirmación
SELECT 'Tipos de extras simplificados: Limpieza, Transporte de ida, Transporte de vuelta' as mensaje;

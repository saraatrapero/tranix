-- ================================================
-- FIX RÁPIDO PARA SUBALBARANES DE LIMPIEZA
-- ================================================
-- Este script solo actualiza datos existentes, no crea tablas nuevas

-- ================================================
-- PASO 1: VERIFICAR TIPO DE EXTRA DE LIMPIEZA
-- ================================================

-- Asegurar que existe el tipo de limpieza (tabla tipos_extras, no tipos_extra)
INSERT INTO tipos_extras (id, nombre, descripcion, tipo_calculo, precio_base, activo)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Limpieza',
  'Servicio de limpieza (cantidad y precio manual)',
  'fijo',
  0,
  true
)
ON CONFLICT (id) DO UPDATE SET
  nombre = 'Limpieza',
  descripcion = 'Servicio de limpieza (cantidad y precio manual)',
  tipo_calculo = 'fijo',
  activo = true;

-- ================================================
-- PASO 2: ASEGURAR COLUMNAS EN TABLA ALBARANES
-- ================================================

-- Estas columnas ya deberían existir, pero por si acaso
ALTER TABLE albaranes 
ADD COLUMN IF NOT EXISTS tipo_servicio TEXT;

ALTER TABLE albaranes
ADD COLUMN IF NOT EXISTS albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE;

ALTER TABLE albaranes
ADD COLUMN IF NOT EXISTS es_subalbaran BOOLEAN DEFAULT false;

ALTER TABLE albaranes
ADD COLUMN IF NOT EXISTS numero_limpieza INTEGER;

-- Crear índices si no existen
CREATE INDEX IF NOT EXISTS idx_albaranes_tipo_servicio ON albaranes(tipo_servicio);
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);

-- ================================================
-- PASO 3: CORREGIR SUBALBARANES EXISTENTES
-- ================================================

-- Actualizar subalbaranes de limpieza para que tengan tipo_servicio = 'limpieza'
UPDATE albaranes
SET tipo_servicio = 'limpieza'
WHERE es_subalbaran = true
  AND numero_limpieza IS NOT NULL
  AND (tipo_servicio IS NULL OR tipo_servicio != 'limpieza');

-- Actualizar observaciones de subalbaranes de limpieza
UPDATE albaranes
SET observaciones = 'Limpieza #' || numero_limpieza
WHERE es_subalbaran = true
  AND numero_limpieza IS NOT NULL
  AND tipo_servicio = 'limpieza'
  AND (observaciones IS NULL OR observaciones NOT LIKE 'Limpieza #%');

-- ================================================
-- PASO 4: VERIFICACIÓN
-- ================================================

-- Mostrar configuración actual
SELECT 
  '✅ Tipo Extra Limpieza' as verificacion,
  id,
  nombre,
  descripcion,
  tipo_calculo,
  activo
FROM tipos_extras
WHERE id = '11111111-1111-1111-1111-111111111111'
LIMIT 1;

-- Mostrar estadísticas de subalbaranes
SELECT 
  '✅ Subalbaranes de Limpieza' as verificacion,
  COUNT(*) as total_subalbaranes,
  COUNT(CASE WHEN tipo_servicio = 'limpieza' THEN 1 END) as con_tipo_correcto,
  COUNT(CASE WHEN tipo_servicio IS NULL OR tipo_servicio != 'limpieza' THEN 1 END) as sin_tipo_correcto
FROM albaranes
WHERE es_subalbaran = true AND numero_limpieza IS NOT NULL;

-- Mostrar ejemplo de subalbaranes
SELECT 
  '✅ Ejemplo de Subalbaranes' as verificacion,
  numero_albaran,
  tipo,
  tipo_servicio,
  numero_limpieza,
  LEFT(observaciones, 50) as observaciones_preview,
  fecha_entrega
FROM albaranes
WHERE es_subalbaran = true AND numero_limpieza IS NOT NULL
ORDER BY created_at DESC
LIMIT 5;

-- Verificar función crear_albaranes_completos
SELECT 
  '✅ Función SQL' as verificacion,
  proname as nombre_funcion,
  prokind as tipo,
  CASE 
    WHEN prokind = 'f' THEN 'Función normal'
    WHEN prokind = 'p' THEN 'Procedimiento'
    ELSE 'Otro'
  END as tipo_descripcion
FROM pg_proc
WHERE proname IN ('crear_albaranes_completos', 'crear_albaranes_con_limpiezas')
ORDER BY proname;

-- Mensaje final
SELECT 
  '========================================' as mensaje
UNION ALL SELECT '✅ SCRIPT COMPLETADO EXITOSAMENTE'
UNION ALL SELECT '========================================'
UNION ALL SELECT ''
UNION ALL SELECT 'Próximos pasos:'
UNION ALL SELECT '1. Verificar que la función crear_albaranes_completos existe'
UNION ALL SELECT '2. Si no existe, ejecutar scripts/31-mejorar-sistema-subalbaranes.sql'
UNION ALL SELECT '3. Crear un nuevo pedido con extras de limpieza para probar'
UNION ALL SELECT '4. Los subalbaranes deben aparecer con tipo_servicio = limpieza';

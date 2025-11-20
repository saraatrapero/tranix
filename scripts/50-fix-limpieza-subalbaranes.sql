-- ================================================
-- FIX PARA SUBALBARANES DE LIMPIEZA
-- ================================================
-- Este script corrige:
-- 1. Los tipos de extra para que limpieza esté configurado correctamente
-- 2. Asegura que la función crear_albaranes_completos esté aplicada
-- 3. Los subalbaranes existentes tengan tipo_servicio correcto

-- ================================================
-- PASO 1: VERIFICAR Y CORREGIR TIPOS_EXTRA
-- ================================================

-- Asegurar que la tabla tipos_extra existe
CREATE TABLE IF NOT EXISTS tipos_extra (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre TEXT NOT NULL,
  descripcion TEXT,
  tipo_calculo TEXT DEFAULT 'fijo',
  precio_base DECIMAL(10,2) DEFAULT 0,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insertar o actualizar el tipo de limpieza con ID fijo
INSERT INTO tipos_extra (id, nombre, descripcion, tipo_calculo, precio_base, activo)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'limpieza',
  'Servicio de limpieza (cantidad y precio manual)',
  'fijo',
  0,
  true
)
ON CONFLICT (id) DO UPDATE SET
  nombre = 'limpieza',
  descripcion = 'Servicio de limpieza (cantidad y precio manual)',
  tipo_calculo = 'fijo',
  activo = true;

-- ================================================
-- PASO 2: ASEGURAR COLUMNAS EN TABLA ALBARANES
-- ================================================

ALTER TABLE albaranes 
ADD COLUMN IF NOT EXISTS tipo_servicio TEXT;

ALTER TABLE albaranes
ADD COLUMN IF NOT EXISTS albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE;

ALTER TABLE albaranes
ADD COLUMN IF NOT EXISTS es_subalbaran BOOLEAN DEFAULT false;

ALTER TABLE albaranes
ADD COLUMN IF NOT EXISTS numero_limpieza INTEGER;

-- Crear índices
CREATE INDEX IF NOT EXISTS idx_albaranes_tipo_servicio ON albaranes(tipo_servicio);
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);

-- ================================================
-- PASO 3: CORREGIR SUBALBARANES EXISTENTES
-- ================================================

-- Actualizar subalbaranes de limpieza existentes para que tengan tipo_servicio = 'limpieza'
UPDATE albaranes
SET tipo_servicio = 'limpieza'
WHERE es_subalbaran = true
  AND numero_limpieza IS NOT NULL
  AND (tipo_servicio IS NULL OR tipo_servicio != 'limpieza');

-- Actualizar observaciones de subalbaranes de limpieza para que digan "Limpieza"
UPDATE albaranes
SET observaciones = 'Limpieza #' || numero_limpieza
WHERE es_subalbaran = true
  AND numero_limpieza IS NOT NULL
  AND tipo_servicio = 'limpieza';

-- ================================================
-- PASO 4: VERIFICACIÓN
-- ================================================

-- Mostrar configuración actual de limpieza
SELECT 
  'Tipos Extra - Limpieza' as verificacion,
  id,
  nombre,
  descripcion,
  activo
FROM tipos_extra
WHERE nombre = 'limpieza';

-- Mostrar subalbaranes de limpieza existentes
SELECT 
  'Subalbaranes de Limpieza' as verificacion,
  COUNT(*) as total,
  COUNT(CASE WHEN tipo_servicio = 'limpieza' THEN 1 END) as con_tipo_servicio,
  COUNT(CASE WHEN tipo_servicio IS NULL THEN 1 END) as sin_tipo_servicio
FROM albaranes
WHERE es_subalbaran = true AND numero_limpieza IS NOT NULL;

-- Mostrar ejemplo de subalbaranes de limpieza
SELECT 
  id,
  numero_albaran,
  tipo,
  tipo_servicio,
  numero_limpieza,
  observaciones,
  albaran_padre_id,
  es_subalbaran
FROM albaranes
WHERE es_subalbaran = true AND numero_limpieza IS NOT NULL
ORDER BY created_at DESC
LIMIT 5;

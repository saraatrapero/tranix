-- Script 29: Añadir columna precios a tabla articulos
-- Permite guardar múltiples opciones de precio (por día, hora, metro, evento, mes, etc.)
-- EJECUTAR PASO A PASO

-- PASO 1: Añadir columna precios sin DEFAULT para evitar timeout
ALTER TABLE articulos
ADD COLUMN IF NOT EXISTS precios JSONB;

-- PASO 2: Añadir comentario
COMMENT ON COLUMN articulos.precios IS 'Objeto JSON con múltiples opciones de precio. Estructura: {tipo: {activo: boolean, valor: number}}';

-- PASO 3: Migrar precio_dia existente al objeto precios
-- Solo para registros donde precios es NULL
UPDATE articulos 
SET precios = jsonb_build_object(
  'metro', jsonb_build_object('activo', false, 'valor', 0),
  'hora', jsonb_build_object('activo', false, 'valor', 0),
  'dia', jsonb_build_object('activo', true, 'valor', COALESCE(precio_dia, 0)),
  'diaCalendario', jsonb_build_object('activo', false, 'valor', 0),
  'noche', jsonb_build_object('activo', false, 'valor', 0),
  'evento', jsonb_build_object('activo', false, 'valor', 0),
  'mes', jsonb_build_object('activo', false, 'valor', 0)
)
WHERE precios IS NULL;

-- PASO 4: Crear índice GIN para búsquedas eficientes
CREATE INDEX IF NOT EXISTS idx_articulos_precios_gin 
ON articulos USING GIN (precios);

-- Verificar migración
SELECT 
  id,
  nombre,
  precio_dia,
  precios->>'dia' as precio_dia_objeto,
  precios
FROM articulos 
LIMIT 5;

-- Contar artículos con precios configurados
SELECT 
  'Total artículos' as descripcion,
  COUNT(*) as cantidad
FROM articulos
UNION ALL
SELECT 
  'Con precios configurados' as descripcion,
  COUNT(*) as cantidad
FROM articulos 
WHERE precios IS NOT NULL 
  AND precios != '{}'::jsonb;

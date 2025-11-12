-- Script 29: Añadir columna precios a tabla articulos
-- Permite guardar múltiples opciones de precio (por día, hora, metro, evento, mes, etc.)

-- Añadir columna precios (JSONB para almacenar objeto con múltiples precios)
ALTER TABLE articulos
ADD COLUMN IF NOT EXISTS precios JSONB DEFAULT '{
  "metro": {"activo": false, "valor": 0},
  "hora": {"activo": false, "valor": 0},
  "dia": {"activo": true, "valor": 0},
  "diaCalendario": {"activo": false, "valor": 0},
  "noche": {"activo": false, "valor": 0},
  "evento": {"activo": false, "valor": 0},
  "mes": {"activo": false, "valor": 0}
}'::jsonb;

COMMENT ON COLUMN articulos.precios IS 'Objeto JSON con múltiples opciones de precio. Estructura: {tipo: {activo: boolean, valor: number}}';

-- Migrar precio_dia existente al objeto precios (solo si existe precio_dia y precios está vacío o es null)
UPDATE articulos 
SET precios = jsonb_set(
  COALESCE(precios, '{}'::jsonb),
  '{dia}',
  jsonb_build_object('activo', true, 'valor', COALESCE(precio_dia, precio_alquiler, 0))
)
WHERE (precios IS NULL OR precios = '{}'::jsonb OR (precios->>'dia')::jsonb->>'activo' = 'false')
  AND (precio_dia > 0 OR precio_alquiler > 0);

-- Crear índice GIN para búsquedas eficientes en el objeto JSON
CREATE INDEX IF NOT EXISTS idx_articulos_precios_gin 
ON articulos USING GIN (precios);

-- Verificar migración
SELECT 
  id,
  nombre,
  precio_dia,
  precio_alquiler,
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

-- ================================================
-- 54 - DIAGNÓSTICO TABLAS Y COLUMNAS
-- ================================================
-- Verifica qué tablas y columnas existen en la base de datos
-- Útil para diagnosticar errores como "column 'categoria_id' does not exist"

-- Verificar tablas principales
SELECT
  'Verificación de tablas principales' AS seccion,
  schemaname,
  tablename,
  tableowner
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('usuarios', 'clientes', 'categorias', 'articulos', 'pedidos', 'items_pedido')
ORDER BY tablename;

-- Verificar columnas de tabla articulos
SELECT
  'Columnas de tabla articulos' AS seccion,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'articulos'
  AND table_schema = 'public'
ORDER BY ordinal_position;

-- Verificar si existe categoria_id específicamente
SELECT
  'Verificación categoria_id' AS seccion,
  CASE
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'articulos'
        AND column_name = 'categoria_id'
        AND table_schema = 'public'
    ) THEN '✅ categoria_id existe en articulos'
    ELSE '❌ categoria_id NO existe en articulos - ejecute primero 01-create-tables.sql'
  END AS estado;

-- Verificar tabla categorias
SELECT
  'Tabla categorias' AS seccion,
  CASE
    WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'categorias' AND table_schema = 'public')
    THEN '✅ tabla categorias existe'
    ELSE '❌ tabla categorias NO existe - ejecute primero 01-create-tables.sql'
  END AS estado,
  (SELECT COUNT(*) FROM categorias) AS registros;

-- Verificar tabla clientes
SELECT
  'Tabla clientes' AS seccion,
  CASE
    WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'clientes' AND table_schema = 'public')
    THEN '✅ tabla clientes existe'
    ELSE '❌ tabla clientes NO existe - ejecute scripts de extras'
  END AS estado,
  CASE
    WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'clientes' AND table_schema = 'public')
    THEN (SELECT COUNT(*) FROM clientes)
    ELSE 0
  END AS registros;

-- Diagnóstico final
SELECT
  'DIAGNÓSTICO FINAL' AS resultado,
  CASE
    WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'articulos' AND column_name = 'categoria_id')
       AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'categorias')
    THEN '✅ Base de datos preparada para facturación recurrente'
    ELSE '❌ Base de datos incompleta - ejecute scripts en orden correcto:

1. scripts/01-create-tables.sql (crea tablas con categoria_id)
2. scripts/02-seed-data.sql (puede usar categoria_id)
3. scripts/22-create-extras-tables.sql
4. scripts/23-create-facturacion-recurrente.sql

Luego los scripts de facturación recurrente.'
  END AS estado;
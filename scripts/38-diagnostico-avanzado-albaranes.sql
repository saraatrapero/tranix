-- ================================================
-- DIAGNÓSTICO AVANZADO: Verificar dependencias de albaranes
-- ================================================

-- 1. Verificar todas las vistas que dependen de la tabla albaranes
SELECT
    'Vistas dependientes de albaranes:' as info,
    schemaname,
    viewname,
    definition
FROM pg_views
WHERE definition ILIKE '%albaranes%'
AND schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY schemaname, viewname;

-- 2. Verificar objetos con nombre 'albaranes' en todos los esquemas
SELECT
    'Objetos con nombre albaranes:' as info,
    n.nspname as schema,
    CASE c.relkind
        WHEN 'r' THEN 'TABLE'
        WHEN 'v' THEN 'VIEW'
        WHEN 'm' THEN 'MATERIALIZED VIEW'
        WHEN 'i' THEN 'INDEX'
        WHEN 'S' THEN 'SEQUENCE'
        WHEN 't' THEN 'TOAST TABLE'
        WHEN 'f' THEN 'FOREIGN TABLE'
        ELSE 'UNKNOWN (' || c.relkind::text || ')'
    END as tipo,
    c.relname as nombre
FROM pg_class c
JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE c.relname = 'albaranes'
ORDER BY n.nspname;

-- 3. Verificar si hay vistas que podrían estar causando conflictos
SELECT
    'Posibles vistas problemáticas:' as info,
    schemaname,
    viewname
FROM pg_views
WHERE schemaname = 'public'
AND (viewname = 'albaranes' OR viewname ILIKE '%albaranes%')
ORDER BY viewname;

-- 4. Verificar columnas actuales de albaranes
SELECT
    'Columnas actuales de albaranes:' as info,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'albaranes'
AND table_schema = 'public'
ORDER BY ordinal_position;

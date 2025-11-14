-- ================================================
-- DIAGNÓSTICO: Verificar esquema real de las tablas
-- ================================================

-- Columnas de la tabla pedidos
SELECT
    'Columnas de pedidos:' as tabla,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'pedidos'
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Columnas de la tabla extras_pedido
SELECT
    'Columnas de extras_pedido:' as tabla,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'extras_pedido'
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Columnas de la tabla albaranes
SELECT
    'Columnas de albaranes:' as tabla,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'albaranes'
AND table_schema = 'public'
ORDER BY ordinal_position;

SELECT '✅ Esquema verificado' as status;

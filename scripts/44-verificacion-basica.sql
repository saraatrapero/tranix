-- ================================================
-- VERIFICACIÓN BÁSICA: ¿Existen las tablas?
-- ================================================

-- Verificar si las tablas existen
SELECT
    'Tablas existentes:' as check,
    schemaname,
    tablename,
    tableowner
FROM pg_tables
WHERE schemaname = 'public'
AND tablename IN ('pedidos', 'extras_pedido', 'albaranes', 'items_pedido')
ORDER BY tablename;

-- Si existen, mostrar algunas filas de ejemplo
SELECT 'Primeras filas de pedidos:' as tabla, * FROM pedidos LIMIT 1;

SELECT 'Primeras filas de extras_pedido:' as tabla, * FROM extras_pedido LIMIT 1;

SELECT 'Primeras filas de albaranes:' as tabla, * FROM albaranes LIMIT 1;

-- Verificar funciones disponibles
SELECT
    'Funciones disponibles:' as check,
    proname as nombre,
    pg_get_function_identity_arguments(oid) as args
FROM pg_proc
WHERE proname LIKE '%albaranes%'
ORDER BY proname;

SELECT '✅ Verificación básica completada' as status;

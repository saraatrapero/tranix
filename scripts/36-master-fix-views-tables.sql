-- ================================================
-- MASTER FIX: Solución completa para vistas/tablas
-- ================================================
-- Ejecutar este script para resolver completamente el problema
-- "SQL execution error: cannot drop columns from view"

-- PASO 1: Ejecutar limpieza de emergencia
\i scripts/34-emergency-view-fix.sql

-- PASO 2: Crear funciones de seguridad
\i scripts/33-safe-alter-table-function.sql

-- PASO 3: Crear wrapper adicional
\i scripts/35-alter-table-wrapper.sql

-- PASO 4: Ejecutar diagnóstico y corrección
\i scripts/32-fix-views-tables-conflict.sql

-- ================================================
-- VERIFICACIÓN FINAL
-- ================================================

DO $$
DECLARE
    obj_record RECORD;
    total_tables INTEGER := 0;
    total_views INTEGER := 0;
BEGIN
    RAISE NOTICE '=== VERIFICACIÓN FINAL ===';

    -- Contar tablas
    SELECT COUNT(*) INTO total_tables
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relkind IN ('r','p')
    AND n.nspname = 'public'
    AND c.relname IN ('clientes', 'reservas', 'pedidos', 'albaranes', 'articulos', 'proveedores');

    -- Contar vistas conflictivas
    SELECT COUNT(*) INTO total_views
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relkind = 'v'
    AND n.nspname = 'public'
    AND c.relname IN ('clientes', 'reservas', 'pedidos', 'albaranes', 'articulos', 'proveedores');

    RAISE NOTICE 'Tablas principales encontradas: %', total_tables;
    RAISE NOTICE 'Vistas conflictivas encontradas: %', total_views;

    IF total_views = 0 THEN
        RAISE NOTICE '✅ ÉXITO: No hay vistas conflictivas. El problema está resuelto.';
    ELSE
        RAISE NOTICE '❌ ERROR: Aún hay % vistas conflictivas. Revisa los logs.', total_views;

        FOR obj_record IN
            SELECT c.relname as name, 'VIEW' as type
            FROM pg_class c
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE c.relkind = 'v'
            AND n.nspname = 'public'
            AND c.relname IN ('clientes', 'reservas', 'pedidos', 'albaranes', 'articulos', 'proveedores')
        LOOP
            RAISE NOTICE 'Vista conflictiva: %', obj_record.name;
        END LOOP;
    END IF;
END $$;
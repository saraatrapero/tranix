-- ================================================
-- LIMPIEZA FORZADA: Eliminar cualquier vista llamada 'albaranes'
-- ================================================

DO $$
DECLARE
    rec RECORD;
BEGIN
    RAISE NOTICE '=== LIMPIEZA FORZADA DE VISTAS LLAMADAS albaranes ===';

    -- Buscar y eliminar cualquier vista llamada 'albaranes' en cualquier esquema
    FOR rec IN
        SELECT n.nspname as schema_name, c.relname as object_name
        FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'albaranes'
        AND c.relkind = 'v'  -- solo vistas
        AND n.nspname NOT IN ('pg_catalog', 'information_schema')
    LOOP
        RAISE NOTICE 'Eliminando vista % en esquema %', rec.object_name, rec.schema_name;
        EXECUTE 'DROP VIEW ' || rec.schema_name || '.' || rec.object_name || ' CASCADE';
    END LOOP;

    RAISE NOTICE '=== VERIFICACIÓN FINAL ===';

    -- Verificar que no queden vistas llamadas 'albaranes'
    IF EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'albaranes'
        AND c.relkind = 'v'
        AND n.nspname NOT IN ('pg_catalog', 'information_schema')
    ) THEN
        RAISE WARNING '⚠️  Aún quedan vistas llamadas albaranes';
    ELSE
        RAISE NOTICE '✅ No quedan vistas llamadas albaranes';
    END IF;

    -- Verificar que la tabla albaranes existe
    IF EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'albaranes'
        AND c.relkind = 'r'
        AND n.nspname = 'public'
    ) THEN
        RAISE NOTICE '✅ Tabla albaranes existe en public';
    ELSE
        RAISE WARNING '⚠️  Tabla albaranes NO existe en public';
    END IF;
END $$;

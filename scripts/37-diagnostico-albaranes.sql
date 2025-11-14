-- ================================================
-- DIAGNÓSTICO: Verificar tipo de objeto 'albaranes'
-- ================================================

DO $$
DECLARE
    obj_type TEXT;
    schema_name TEXT;
BEGIN
    -- Verificar qué tipo de objeto es 'albaranes'
    SELECT
        CASE c.relkind
            WHEN 'r' THEN 'TABLE'
            WHEN 'v' THEN 'VIEW'
            WHEN 'm' THEN 'MATERIALIZED VIEW'
            WHEN 'i' THEN 'INDEX'
            WHEN 'S' THEN 'SEQUENCE'
            WHEN 't' THEN 'TOAST TABLE'
            WHEN 'f' THEN 'FOREIGN TABLE'
            ELSE 'UNKNOWN (' || c.relkind::text || ')'
        END,
        n.nspname
    INTO obj_type, schema_name
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'albaranes'
    AND n.nspname NOT IN ('pg_catalog', 'information_schema');

    IF FOUND THEN
        RAISE NOTICE 'Objeto ''albaranes'' encontrado: Tipo = %, Schema = %', obj_type, schema_name;

        IF obj_type = 'VIEW' THEN
            RAISE NOTICE '⚠️  ALERTA: albaranes es una vista, no una tabla. Esto explica el error.';
            RAISE NOTICE 'Ejecutando DROP VIEW albaranes CASCADE;';
            EXECUTE 'DROP VIEW albaranes CASCADE';
            RAISE NOTICE 'Vista albaranes eliminada.';
        ELSIF obj_type = 'TABLE' THEN
            RAISE NOTICE '✅ albaranes es una tabla correcta.';
        ELSE
            RAISE NOTICE '⚠️  albaranes es de tipo %', obj_type;
        END IF;
    ELSE
        RAISE NOTICE '❌ No se encontró el objeto ''albaranes'' en esquemas de usuario.';
    END IF;
END $$;

-- Verificar si existe la tabla albaranes después del diagnóstico
SELECT
    CASE WHEN EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'albaranes'
        AND c.relkind = 'r'
        AND n.nspname = 'public'
    ) THEN '✅ Tabla albaranes existe correctamente'
    ELSE '❌ Tabla albaranes NO existe o es incorrecta'
    END as estado_tabla;

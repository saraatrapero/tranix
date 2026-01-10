-- ================================================
-- FIX: Resolver conflicto entre vistas y tablas
-- ================================================
-- Este script diagnostica y corrige conflictos entre vistas y tablas
-- que pueden causar errores "cannot drop columns from view"

DO $$
DECLARE
    obj_record RECORD;
    conflict_count INTEGER := 0;
BEGIN
    RAISE NOTICE '=== DIAGNÓSTICO DE CONFLICTOS VISTA/TABLA ===';

    -- Buscar objetos que existen tanto como tabla como vista
    FOR obj_record IN
        SELECT
            c.relname as object_name,
            CASE
                WHEN c.relkind = 'r' THEN 'TABLE'
                WHEN c.relkind = 'v' THEN 'VIEW'
                ELSE 'OTHER'
            END as object_type,
            n.nspname as schema_name
        FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'public'
        AND c.relname IN ('clientes', 'reservas', 'pedidos', 'albaranes', 'articulos', 'proveedores')
        ORDER BY c.relname, c.relkind
    LOOP
        RAISE NOTICE 'Objeto encontrado: % (%) en esquema %', obj_record.object_name, obj_record.object_type, obj_record.schema_name;
        conflict_count := conflict_count + 1;
    END LOOP;

    IF conflict_count = 0 THEN
        RAISE NOTICE '✅ No se encontraron conflictos entre vistas y tablas';
        RETURN;
    END IF;

    RAISE NOTICE '=== CORRIENDO CORRECCIONES ===';

    -- Si existe una vista llamada 'clientes', eliminarla (debe ser tabla)
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'clientes' AND c.relkind = 'v' AND n.nspname = 'public'
    ) THEN
        RAISE NOTICE 'Eliminando vista duplicada clientes...';
        DROP VIEW IF EXISTS clientes;
    END IF;

    -- Si existe una vista llamada 'reservas', eliminarla (debe ser tabla)
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'reservas' AND c.relkind = 'v' AND n.nspname = 'public'
    ) THEN
        RAISE NOTICE 'Eliminando vista duplicada reservas...';
        DROP VIEW IF EXISTS reservas;
    END IF;

    -- Si existe una vista llamada 'pedidos', eliminarla (debe ser tabla)
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'pedidos' AND c.relkind = 'v' AND n.nspname = 'public'
    ) THEN
        RAISE NOTICE 'Eliminando vista duplicada pedidos...';
        DROP VIEW IF EXISTS pedidos;
    END IF;

    -- Verificar que las tablas principales existan
    IF NOT EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'clientes' AND c.relkind IN ('r','p') AND n.nspname = 'public'
    ) THEN
        RAISE EXCEPTION '❌ Tabla clientes no existe. Ejecuta primero los scripts de creación de tablas.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'reservas' AND c.relkind IN ('r','p') AND n.nspname = 'public'
    ) THEN
        RAISE EXCEPTION '❌ Tabla reservas no existe. Ejecuta primero los scripts de creación de tablas.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = 'pedidos' AND c.relkind IN ('r','p') AND n.nspname = 'public'
    ) THEN
        RAISE EXCEPTION '❌ Tabla pedidos no existe. Ejecuta primero los scripts de creación de tablas.';
    END IF;

    RAISE NOTICE '✅ Corrección completada. Las tablas principales ahora existen correctamente.';

END $$;

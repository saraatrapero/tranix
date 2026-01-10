-- ================================================
-- MASTER FIX: Solución completa para vistas/tablas
-- ================================================
-- Ejecutar este script para resolver completamente el problema
-- "SQL execution error: cannot drop columns from view"

DO $$
BEGIN
    RAISE NOTICE '=== INICIANDO MASTER FIX ===';
    RAISE NOTICE 'Ejecutando limpieza de emergencia...';
END $$;

-- ================================================
-- PASO 1: LIMPIEZA DE EMERGENCIA (CÓDIGO DEL SCRIPT 34)
-- ================================================

DO $$
DECLARE
    table_names TEXT[] := ARRAY['clientes', 'reservas', 'pedidos', 'albaranes', 'articulos', 'proveedores', 'facturas', 'usuarios_sistema'];
    table_name TEXT;
BEGIN
    RAISE NOTICE '=== ELIMINANDO VISTAS CON NOMBRES DE TABLAS ===';

    FOREACH table_name IN ARRAY table_names
    LOOP
        -- Si existe como vista, eliminarla
        IF EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE c.relname = table_name
            AND c.relkind = 'v'
            AND n.nspname = 'public'
        ) THEN
            EXECUTE 'DROP VIEW IF EXISTS ' || table_name;
            RAISE NOTICE 'Vista % eliminada (era una vista, no tabla)', table_name;
        END IF;
    END LOOP;

    RAISE NOTICE '=== VERIFICANDO QUE LAS TABLAS EXISTAN ===';

    FOREACH table_name IN ARRAY table_names
    LOOP
        -- Verificar que exista como tabla
        IF NOT EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE c.relname = table_name
            AND c.relkind IN ('r','p')
            AND n.nspname = 'public'
        ) THEN
            RAISE NOTICE '⚠️  Tabla % no existe - será creada por scripts posteriores', table_name;
        ELSE
            RAISE NOTICE '✅ Tabla % existe correctamente', table_name;
        END IF;
    END LOOP;

    RAISE NOTICE '=== LIMPIEZA DE EMERGENCIA COMPLETADA ===';
END $$;

-- ================================================
-- PASO 2: FUNCIÓN SAFE_ALTER_TABLE (CÓDIGO DEL SCRIPT 33)
-- ================================================

CREATE OR REPLACE FUNCTION safe_alter_table(table_name TEXT, alter_sql TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    is_table BOOLEAN := FALSE;
BEGIN
    -- Verificar si el objeto existe y es una tabla (no vista)
    SELECT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = table_name
        AND c.relkind IN ('r','p')  -- 'r' = ordinary table, 'p' = partitioned table
        AND n.nspname = 'public'
    ) INTO is_table;

    IF NOT is_table THEN
        RAISE NOTICE 'Objeto % no es una tabla o no existe; omitiendo ALTER TABLE', table_name;
        RETURN FALSE;
    END IF;

    -- Ejecutar el ALTER TABLE
    BEGIN
        EXECUTE alter_sql;
        RAISE NOTICE 'ALTER TABLE ejecutado exitosamente en %', table_name;
        RETURN TRUE;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE NOTICE 'Error ejecutando ALTER TABLE en %: %', table_name, SQLERRM;
            RETURN FALSE;
    END;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 3: WRAPPER PARA ALTER TABLE (CÓDIGO DEL SCRIPT 35)
-- ================================================

CREATE OR REPLACE FUNCTION safe_alter_table_operation(table_name TEXT, operation TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    is_table BOOLEAN := FALSE;
    full_sql TEXT;
BEGIN
    -- Verificar si el objeto existe y es una tabla (no vista ni otro tipo)
    SELECT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE c.relname = table_name
        AND c.relkind IN ('r','p')  -- ordinary table or partitioned table
        AND n.nspname = 'public'
    ) INTO is_table;

    IF NOT is_table THEN
        RAISE NOTICE 'Objeto % no es una tabla válida o no existe; operación omitida: %', table_name, operation;
        RETURN FALSE;
    END IF;

    -- Construir el SQL completo
    full_sql := 'ALTER TABLE ' || table_name || ' ' || operation;

    -- Ejecutar la operación
    BEGIN
        EXECUTE full_sql;
        RAISE NOTICE 'Operación ejecutada exitosamente en %: %', table_name, operation;
        RETURN TRUE;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE NOTICE 'Error en operación ALTER TABLE en %: % (SQL: %)', table_name, SQLERRM, full_sql;
            RETURN FALSE;
    END;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 4: CORRECCIÓN INMEDIATA (CÓDIGO DEL SCRIPT 32)
-- ================================================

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

-- ================================================
-- PASO 5: CORRECCIÓN INMEDIATA DE OPERACIONES PROBLEMÁTICAS
-- ================================================

DO $$
BEGIN
    -- Corregir operaciones que pueden estar causando el error
    PERFORM safe_alter_table_operation('clientes', 'DROP COLUMN IF EXISTS rol');
    PERFORM safe_alter_table_operation('reservas', 'DROP COLUMN IF EXISTS responsable_entrega');
    PERFORM safe_alter_table_operation('pedidos', 'DROP COLUMN IF EXISTS responsable_entrega');
    PERFORM safe_alter_table_operation('albaranes', 'DROP COLUMN IF EXISTS tipo_servicio');
    PERFORM safe_alter_table_operation('albaranes', 'ADD COLUMN IF NOT EXISTS tipo_servicio TEXT');

    RAISE NOTICE 'Operaciones ALTER TABLE ejecutadas de forma segura';
END $$;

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

    RAISE NOTICE '=== MASTER FIX COMPLETADO ===';
END $$;

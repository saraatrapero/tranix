-- ================================================
-- EMERGENCY FIX: Eliminar vistas conflictivas
-- ================================================
-- Script de emergencia para eliminar vistas que tienen nombres de tablas
-- Ejecutar ESTE script ANTES que cualquier otro script que haga ALTER TABLE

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

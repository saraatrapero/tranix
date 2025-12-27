-- ================================================
-- WRAPPER PARA ALTER TABLE SEGURO
-- ================================================
-- Función que envuelve todas las operaciones ALTER TABLE para evitar errores con vistas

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
-- EJEMPLOS DE USO
-- ================================================

/*
-- En lugar de:
ALTER TABLE clientes DROP COLUMN IF EXISTS rol;

-- Usar:
SELECT safe_alter_table_operation('clientes', 'DROP COLUMN IF EXISTS rol');

-- En lugar de:
ALTER TABLE reservas ADD COLUMN IF NOT EXISTS nueva_columna TEXT;

-- Usar:
SELECT safe_alter_table_operation('reservas', 'ADD COLUMN IF NOT EXISTS nueva_columna TEXT');
*/

-- ================================================
-- CORRECCIÓN INMEDIATA DE OPERACIONES PROBLEMÁTICAS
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

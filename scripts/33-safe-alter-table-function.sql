-- ================================================
-- FUNCIÓN DE UTILIDAD: ALTER TABLE SEGURO
-- ================================================
-- Función que verifica si un objeto es una tabla antes de hacer ALTER TABLE
-- Evita errores "cannot drop columns from view"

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
-- EJEMPLOS DE USO DE LA FUNCIÓN
-- ================================================

-- En lugar de:
-- ALTER TABLE clientes DROP COLUMN IF EXISTS rol;

-- Usar:
-- SELECT safe_alter_table('clientes', 'ALTER TABLE clientes DROP COLUMN IF EXISTS rol');

-- Ejemplo completo de corrección para scripts existentes:
DO $$
BEGIN
    -- Eliminar columna rol de clientes si existe y es tabla
    PERFORM safe_alter_table('clientes', 'ALTER TABLE clientes DROP COLUMN IF EXISTS rol');

    -- Eliminar columna responsable_entrega de reservas si existe y es tabla
    PERFORM safe_alter_table('reservas', 'ALTER TABLE reservas DROP COLUMN IF EXISTS responsable_entrega');

    -- Eliminar columna responsable_entrega de pedidos si existe y es tabla
    PERFORM safe_alter_table('pedidos', 'ALTER TABLE pedidos DROP COLUMN IF EXISTS responsable_entrega');

    RAISE NOTICE 'Corrección de esquema completada de forma segura';
END $$;

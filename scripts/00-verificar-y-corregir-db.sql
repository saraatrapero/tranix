-- ================================================
-- SCRIPT DE VERIFICACIÓN Y CORRECCIÓN DE BASE DE DATOS
-- Ejecutar ANTES de cualquier otro script para asegurar compatibilidad
-- ================================================

-- 1. Verificar y crear secuencias necesarias
CREATE SEQUENCE IF NOT EXISTS albaranes_numero_seq START WITH 1;

-- 2. Verificar y agregar columnas faltantes en tabla albaranes
DO $$
BEGIN
    -- Verificar si existe la columna pedido_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'albaranes' AND column_name = 'pedido_id'
    ) THEN
        ALTER TABLE albaranes ADD COLUMN pedido_id UUID REFERENCES pedidos(id) ON DELETE CASCADE;
        RAISE NOTICE 'Columna pedido_id agregada a tabla albaranes';
    END IF;

    -- Verificar si existe la columna albaran_padre_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'albaranes' AND column_name = 'albaran_padre_id'
    ) THEN
        ALTER TABLE albaranes ADD COLUMN albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE;
        RAISE NOTICE 'Columna albaran_padre_id agregada a tabla albaranes';
    END IF;

    -- Verificar si existe la columna es_subalbaran
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'albaranes' AND column_name = 'es_subalbaran'
    ) THEN
        ALTER TABLE albaranes ADD COLUMN es_subalbaran BOOLEAN DEFAULT false;
        RAISE NOTICE 'Columna es_subalbaran agregada a tabla albaranes';
    END IF;

    -- Verificar si existe la columna numero_limpieza
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'albaranes' AND column_name = 'numero_limpieza'
    ) THEN
        ALTER TABLE albaranes ADD COLUMN numero_limpieza INTEGER;
        RAISE NOTICE 'Columna numero_limpieza agregada a tabla albaranes';
    END IF;

    -- Verificar si existe la columna tipo_servicio
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'albaranes' AND column_name = 'tipo_servicio'
    ) THEN
        ALTER TABLE albaranes ADD COLUMN tipo_servicio TEXT;
        RAISE NOTICE 'Columna tipo_servicio agregada a tabla albaranes';
    END IF;
END $$;

-- 3. Verificar y agregar columnas faltantes en tabla items_pedido
DO $$
BEGIN
    -- Verificar si existe la columna pedido_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'items_pedido' AND column_name = 'pedido_id'
    ) THEN
        ALTER TABLE items_pedido ADD COLUMN pedido_id UUID REFERENCES pedidos(id) ON DELETE CASCADE;
        RAISE NOTICE 'Columna pedido_id agregada a tabla items_pedido';
    END IF;
END $$;

-- 4. Verificar y crear índices necesarios
CREATE INDEX IF NOT EXISTS idx_albaranes_pedido ON albaranes(pedido_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);
CREATE INDEX IF NOT EXISTS idx_albaranes_tipo_servicio ON albaranes(tipo_servicio);
CREATE INDEX IF NOT EXISTS idx_items_pedido ON items_pedido(pedido_id);

-- 5. Verificar tablas críticas existen
DO $$
DECLARE
    tablas_faltantes TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'albaranes') THEN
        tablas_faltantes := array_append(tablas_faltantes, 'albaranes');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'pedidos') THEN
        tablas_faltantes := array_append(tablas_faltantes, 'pedidos');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'items_pedido') THEN
        tablas_faltantes := array_append(tablas_faltantes, 'items_pedido');
    END IF;

    IF array_length(tablas_faltantes, 1) > 0 THEN
        RAISE EXCEPTION 'Tablas faltantes: %. Ejecuta primero los scripts de creación de tablas.', array_to_string(tablas_faltantes, ', ');
    END IF;

    RAISE NOTICE '✅ Verificación completada. Todas las tablas y columnas necesarias existen.';
END $$;

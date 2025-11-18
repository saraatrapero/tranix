-- Migración para añadir campo 'tipo' a albaranes existentes
-- Ejecutar este script si ya has creado la tabla de albaranes anteriormente

-- Agregar columna 'tipo' si no existe
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'albaranes' AND column_name = 'tipo'
    ) THEN
        ALTER TABLE albaranes ADD COLUMN tipo VARCHAR(20) NOT NULL DEFAULT 'entrega';
        
        -- Actualizar valores por defecto para albaranes existentes
        -- Los albaranes sin especificar se asumen como de entrega
        UPDATE albaranes SET tipo = 'entrega' WHERE tipo IS NULL OR tipo = '';
        
        RAISE NOTICE 'Columna tipo añadida exitosamente a la tabla albaranes';
    ELSE
        RAISE NOTICE 'La columna tipo ya existe en la tabla albaranes';
    END IF;
END $$;

-- Añadir índice para mejorar búsquedas por tipo
CREATE INDEX IF NOT EXISTS idx_albaranes_tipo ON albaranes(tipo);

-- Agregar constraint para validar valores del tipo
DO $$
BEGIN
    -- Primero eliminar la restricción existente si existe
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'albaranes_tipo_check'
    ) THEN
        ALTER TABLE albaranes DROP CONSTRAINT albaranes_tipo_check;
        RAISE NOTICE 'Constraint anterior eliminado';
    END IF;

    -- Crear nueva restricción con más tipos permitidos
    ALTER TABLE albaranes
    ADD CONSTRAINT albaranes_tipo_check
    CHECK (tipo IN ('entrega', 'recogida', 'limpieza'));

    RAISE NOTICE 'Nueva constraint de validación para tipo añadido exitosamente (entrega, recogida, limpieza)';
END $$;

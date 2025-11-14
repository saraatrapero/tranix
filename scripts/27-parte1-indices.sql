-- ================================================
-- PARTE 1: Solo índices y secuencia
-- ================================================

-- Crear índices (se ejecutarán aunque ya existan)
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);

-- Asegurar que exista la secuencia usada para numerar albaranes (compatibilidad)
CREATE SEQUENCE IF NOT EXISTS albaranes_numero_seq START WITH 1;

SELECT '✅ Parte 1 completada: índices y secuencia creados' as status;

-- Script seguro para aplicar antes de ejecutar scripts que usan albaranes_numero_seq
-- Ejecutar en Supabase SQL Editor: crea la secuencia y asegura columnas necesarias en albaranes

-- 1) Crear secuencia si no existe
CREATE SEQUENCE IF NOT EXISTS albaranes_numero_seq START WITH 1;

-- 2) Asegurar columnas que usan los scripts de subalbaranes
ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE;

ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS es_subalbaran BOOLEAN DEFAULT false;

ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS numero_limpieza INTEGER;

ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS tipo_servicio TEXT;

-- 3) Índices recomendados
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);
CREATE INDEX IF NOT EXISTS idx_albaranes_tipo_servicio ON albaranes(tipo_servicio);

-- Mensaje de ayuda (no ejecutable en Supabase SQL - para tu referencia):
-- Después de ejecutar este script, ejecuta el contenido de scripts/31-mejorar-sistema-subalbaranes.sql
-- o scripts/27-sistema-subalbaranes-limpieza.sql según necesites aplicar la lógica completa.

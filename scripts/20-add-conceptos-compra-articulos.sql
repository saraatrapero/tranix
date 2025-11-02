-- ============================================
-- AGREGAR CAMPOS DE CONCEPTOS DE COMPRA A ARTÍCULOS
-- Script para almacenar conceptos adicionales de compra
-- ============================================

-- Agregar columna para conceptos de compra (JSONB)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS conceptos_compra JSONB DEFAULT '[]'::jsonb;

-- Agregar columna para coste total calculado
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS coste_total DECIMAL(10,2);

-- Comentarios en las columnas
COMMENT ON COLUMN articulos.conceptos_compra IS 'Array de objetos JSON con campos: {id, concepto, coste}. Ej: [{"id":"123","concepto":"Transporte","coste":50.00}]';
COMMENT ON COLUMN articulos.coste_total IS 'Coste total de compra incluyendo coste_compra + suma de conceptos_compra';

-- Crear índice para búsqueda en conceptos
CREATE INDEX IF NOT EXISTS idx_articulos_conceptos_compra ON articulos USING GIN (conceptos_compra);

-- ============================================
-- FIN DEL SCRIPT
-- ============================================

SELECT 'Columnas conceptos_compra y coste_total agregadas correctamente' as mensaje;

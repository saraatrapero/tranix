-- Script 28: Añadir campos de tipo de facturación a items de pedidos y reservas
-- Permite guardar cómo se factura cada artículo (por día, hora, metro, evento, mes, etc.)

-- Añadir columnas a items_reserva
ALTER TABLE items_reserva
ADD COLUMN IF NOT EXISTS tipo_facturacion TEXT DEFAULT 'dia',
ADD COLUMN IF NOT EXISTS unidad_facturacion TEXT DEFAULT 'por día';

COMMENT ON COLUMN items_reserva.tipo_facturacion IS 'Tipo de facturación: metro, hora, dia, diaCalendario, noche, evento, mes';
COMMENT ON COLUMN items_reserva.unidad_facturacion IS 'Texto descriptivo de la unidad: por día, por hora, por evento, etc.';

-- Añadir columnas a items_pedido
ALTER TABLE items_pedido
ADD COLUMN IF NOT EXISTS tipo_facturacion TEXT DEFAULT 'dia',
ADD COLUMN IF NOT EXISTS unidad_facturacion TEXT DEFAULT 'por día';

COMMENT ON COLUMN items_pedido.tipo_facturacion IS 'Tipo de facturación: metro, hora, dia, diaCalendario, noche, evento, mes';
COMMENT ON COLUMN items_pedido.unidad_facturacion IS 'Texto descriptivo de la unidad: por día, por hora, por evento, etc.';

-- Añadir índices para mejorar búsquedas
CREATE INDEX IF NOT EXISTS idx_items_reserva_tipo_facturacion 
ON items_reserva(tipo_facturacion);

CREATE INDEX IF NOT EXISTS idx_items_pedido_tipo_facturacion 
ON items_pedido(tipo_facturacion);

-- Actualizar registros existentes (todos los existentes quedarán como 'dia' por defecto)
UPDATE items_reserva 
SET tipo_facturacion = 'dia', unidad_facturacion = 'por día'
WHERE tipo_facturacion IS NULL;

UPDATE items_pedido 
SET tipo_facturacion = 'dia', unidad_facturacion = 'por día'
WHERE tipo_facturacion IS NULL;

-- Verificar cambios
SELECT 'items_reserva' as tabla, COUNT(*) as total, 
       COUNT(CASE WHEN tipo_facturacion IS NOT NULL THEN 1 END) as con_tipo_facturacion
FROM items_reserva
UNION ALL
SELECT 'items_pedido' as tabla, COUNT(*) as total,
       COUNT(CASE WHEN tipo_facturacion IS NOT NULL THEN 1 END) as con_tipo_facturacion
FROM items_pedido;

-- ============================================
-- AÑADIR CAMPO nombre_evento A RESERVAS
-- ============================================
-- Este campo permite identificar el evento asociado a cada reserva
-- para facilitar búsquedas y organización.

-- Añadir columna nombre_evento a reservas
ALTER TABLE reservas ADD COLUMN IF NOT EXISTS nombre_evento VARCHAR(255);

-- Crear índice para búsquedas por nombre de evento
CREATE INDEX IF NOT EXISTS idx_reservas_nombre_evento ON reservas(nombre_evento);

-- Actualizar comentarios
COMMENT ON COLUMN reservas.nombre_evento IS 'Nombre identificativo del evento (boda, cumpleaños, feria, etc.)';

-- También añadir a pedidos para mantener consistencia
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS nombre_evento VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_pedidos_nombre_evento ON pedidos(nombre_evento);
COMMENT ON COLUMN pedidos.nombre_evento IS 'Nombre identificativo del evento (boda, cumpleaños, feria, etc.)';

-- 64-servicios-sin-fecha.sql
-- Permite dejar un servicio (entrega, recogida o limpieza) "sin definir" y ponerle fecha más adelante.
-- fecha_pendiente = true  -> el servicio no tiene fecha todavía (aparece en Servicios en "Sin fecha definida")
ALTER TABLE albaranes ADD COLUMN IF NOT EXISTS fecha_pendiente BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_albaranes_fecha_pendiente ON albaranes (fecha_pendiente) WHERE fecha_pendiente = true;

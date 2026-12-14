-- 65-limpieza-plan.sql
-- Guarda cómo se programó la limpieza en el pedido/reserva (frecuencia y fechas de cada limpieza).
-- Los servicios de limpieza (subalbaranes) se crean con esas fechas al generar los albaranes del pedido.
ALTER TABLE extras_pedido  ADD COLUMN IF NOT EXISTS limpieza_frecuencia TEXT;
ALTER TABLE extras_pedido  ADD COLUMN IF NOT EXISTS limpieza_fechas DATE[];
ALTER TABLE extras_reserva ADD COLUMN IF NOT EXISTS limpieza_frecuencia TEXT;
ALTER TABLE extras_reserva ADD COLUMN IF NOT EXISTS limpieza_fechas DATE[];

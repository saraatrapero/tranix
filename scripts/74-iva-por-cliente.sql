-- IVA por cliente: tipo (21 / 10 / 0) y, si es 0 %, el motivo que se imprime en la factura.
-- Ejecutar una vez en el SQL Editor de Supabase. Sin este script la app sigue usando el 21 %.
ALTER TABLE clientes ADD COLUMN IF NOT EXISTS tipo_iva NUMERIC(5,2) NOT NULL DEFAULT 21;
ALTER TABLE clientes ADD COLUMN IF NOT EXISTS motivo_exencion TEXT;

-- La factura guarda el tipo y el motivo con que se emitió (no cambian si luego se edita el cliente)
ALTER TABLE facturas ADD COLUMN IF NOT EXISTS tipo_iva NUMERIC(5,2) NOT NULL DEFAULT 21;
ALTER TABLE facturas ADD COLUMN IF NOT EXISTS motivo_exencion TEXT;

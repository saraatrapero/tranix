-- Facturas de proveedor contabilizadas desde Proveedores (PDF + lectura automática)
ALTER TABLE libro_iva_recibidas ADD COLUMN IF NOT EXISTS proveedor_id UUID;
ALTER TABLE libro_iva_recibidas ADD COLUMN IF NOT EXISTS concepto TEXT;
CREATE INDEX IF NOT EXISTS idx_libro_iva_recibidas_proveedor ON libro_iva_recibidas(proveedor_id);

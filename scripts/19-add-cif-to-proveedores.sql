-- Agregar columna CIF a la tabla proveedores
-- Este campo almacena el Código de Identificación Fiscal del proveedor

ALTER TABLE proveedores 
ADD COLUMN IF NOT EXISTS cif VARCHAR(20);

-- Comentario explicativo
COMMENT ON COLUMN proveedores.cif IS 'Código de Identificación Fiscal (CIF/NIF) del proveedor';

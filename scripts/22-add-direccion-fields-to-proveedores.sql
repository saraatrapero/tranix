-- Añadir columnas individuales de dirección a proveedores
-- Para consistencia con la tabla clientes

-- Añadir nuevas columnas
ALTER TABLE proveedores
  ADD COLUMN IF NOT EXISTS calle VARCHAR(255),
  ADD COLUMN IF NOT EXISTS numero VARCHAR(20),
  ADD COLUMN IF NOT EXISTS codigo_postal VARCHAR(10),
  ADD COLUMN IF NOT EXISTS ciudad VARCHAR(100),
  ADD COLUMN IF NOT EXISTS provincia VARCHAR(100),
  ADD COLUMN IF NOT EXISTS pais VARCHAR(100) DEFAULT 'España';

-- Nota: La columna direccion antigua se mantiene por compatibilidad
-- pero los nuevos registros usarán los campos individuales

COMMENT ON COLUMN proveedores.calle IS 'Nombre de la calle';
COMMENT ON COLUMN proveedores.numero IS 'Número de la calle';
COMMENT ON COLUMN proveedores.codigo_postal IS 'Código postal';
COMMENT ON COLUMN proveedores.ciudad IS 'Ciudad';
COMMENT ON COLUMN proveedores.provincia IS 'Provincia';
COMMENT ON COLUMN proveedores.pais IS 'País';

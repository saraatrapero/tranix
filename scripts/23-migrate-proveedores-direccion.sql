-- Migrar direcciones concatenadas a campos individuales en proveedores
-- OPCIONAL: Solo ejecutar si quieres actualizar todos los proveedores existentes de una vez

-- Actualizar proveedores que tienen direccion pero no campos individuales
UPDATE proveedores
SET 
  calle = CASE 
    WHEN direccion ~ '^(.+?)\s+(\d+[A-Za-z]?),.*' 
    THEN regexp_replace(split_part(direccion, ',', 1), '\s+\d+[A-Za-z]?$', '')
    ELSE split_part(direccion, ',', 1)
  END,
  numero = CASE 
    WHEN direccion ~ '^(.+?)\s+(\d+[A-Za-z]?),.*'
    THEN regexp_replace(split_part(direccion, ',', 1), '^.+\s+(\d+[A-Za-z]?)$', '\1')
    ELSE ''
  END,
  codigo_postal = CASE 
    WHEN split_part(direccion, ',', 2) ~ '^\s*(\d{5})\s+(.+)$'
    THEN regexp_replace(split_part(direccion, ',', 2), '^\s*(\d{5})\s+.*', '\1')
    ELSE ''
  END,
  ciudad = CASE 
    WHEN split_part(direccion, ',', 2) ~ '^\s*(\d{5})\s+(.+)$'
    THEN regexp_replace(split_part(direccion, ',', 2), '^\s*\d{5}\s+(.*)', '\1')
    ELSE trim(split_part(direccion, ',', 2))
  END,
  provincia = trim(split_part(direccion, ',', 3))
WHERE 
  direccion IS NOT NULL 
  AND direccion != ''
  AND calle IS NULL;

-- Ver resultado
SELECT 
  nombre,
  direccion as direccion_antigua,
  calle,
  numero,
  codigo_postal,
  ciudad,
  provincia
FROM proveedores
WHERE direccion IS NOT NULL
LIMIT 5;

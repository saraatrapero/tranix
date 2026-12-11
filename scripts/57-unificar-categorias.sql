-- 57 - Unificar categorias (antigua) en categorias_articulos (la que usa la app)
-- Idempotente y NO destructivo: copia las categorías que falten y no borra nada.
-- Ejecutar tras hacer backup (/api/backup).

INSERT INTO categorias_articulos (nombre, valor, activo)
SELECT c.nombre,
       lower(regexp_replace(translate(c.nombre, 'áéíóúÁÉÍÓÚñÑ', 'aeiouaeiounn'), '[^a-zA-Z0-9]+', '_', 'g')),
       true
FROM categorias c
WHERE NOT EXISTS (
  SELECT 1 FROM categorias_articulos ca WHERE lower(ca.nombre) = lower(c.nombre)
)
ON CONFLICT (valor) DO NOTHING;

-- Rellena articulos.categoria (texto) desde categoria_id cuando esté vacío
UPDATE articulos a
SET categoria = ca.valor
FROM categorias c
JOIN categorias_articulos ca ON lower(ca.nombre) = lower(c.nombre)
WHERE a.categoria_id = c.id
  AND (a.categoria IS NULL OR a.categoria = '');

-- Informe: artículos sin categoría tras la migración
SELECT count(*) AS articulos_sin_categoria FROM articulos WHERE categoria IS NULL OR categoria = '';

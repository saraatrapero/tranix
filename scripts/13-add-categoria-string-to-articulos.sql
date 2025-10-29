-- Agregar campo categoria como string a la tabla articulos
-- Esto permite guardar categorías sin necesidad de tabla categorias separada

ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);

-- Comentar: Si ya tenías datos con categoria_id, puedes migrarlos:
-- UPDATE articulos a
-- SET categoria = (SELECT nombre FROM categorias c WHERE c.id = a.categoria_id)
-- WHERE categoria_id IS NOT NULL;

-- Agregar campos faltantes a la tabla articulos
-- Estos campos son necesarios para que funcione la aplicación

-- Campo categoria como string (sin necesidad de tabla categorias)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);

-- Campo cantidad_total (requerido para stock)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS cantidad_total INTEGER NOT NULL DEFAULT 1;

-- Campo precio_por_dia (requerido para alquiler)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS precio_por_dia DECIMAL(10,2) DEFAULT 0;

-- Campo tipo_precio (opcional pero recomendado)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS tipo_precio VARCHAR(50) DEFAULT 'dia';

-- Comentar: Si ya tenías datos con categoria_id, puedes migrarlos:
-- UPDATE articulos a
-- SET categoria = (SELECT nombre FROM categorias c WHERE c.id = a.categoria_id)
-- WHERE categoria_id IS NOT NULL;

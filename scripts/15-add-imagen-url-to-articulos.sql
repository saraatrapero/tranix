-- Agregar columna imagen_url a la tabla articulos
-- Esta columna es necesaria para almacenar la URL de la imagen principal del artículo

ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS imagen_url TEXT;

-- También agregar subtitulo si no existe
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS subtitulo VARCHAR(300);

-- Comentario: Esta columna almacena la URL pública de la imagen del artículo
-- que se sube al bucket 'imagenes' de Supabase Storage

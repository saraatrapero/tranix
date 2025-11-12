-- ============================================
-- Script 30: Sistema de fotos para albaranes
-- ============================================

-- Añadir columna para foto en albaranes
ALTER TABLE albaranes 
ADD COLUMN IF NOT EXISTS foto_entrega TEXT,
ADD COLUMN IF NOT EXISTS foto_fecha TIMESTAMP WITH TIME ZONE;

-- Crear índice para búsqueda de fotos antiguas
CREATE INDEX IF NOT EXISTS idx_albaranes_foto_fecha 
ON albaranes(foto_fecha) 
WHERE foto_fecha IS NOT NULL;

-- Comentarios
COMMENT ON COLUMN albaranes.foto_entrega IS 'URL o path de la foto de la entrega/recogida';
COMMENT ON COLUMN albaranes.foto_fecha IS 'Fecha en que se tomó la foto (para limpieza automática después de 4 meses)';

-- ============================================
-- Función para limpiar fotos antiguas (más de 4 meses)
-- ============================================

CREATE OR REPLACE FUNCTION limpiar_fotos_albaranes_antiguas()
RETURNS TABLE(fotos_eliminadas INTEGER) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count INTEGER := 0;
  v_foto_url TEXT;
  v_foto_path TEXT;
BEGIN
  -- Recorrer albaranes con fotos antiguas (más de 4 meses)
  FOR v_foto_url IN 
    SELECT foto_entrega 
    FROM albaranes 
    WHERE foto_fecha IS NOT NULL 
    AND foto_fecha < NOW() - INTERVAL '4 months'
    AND foto_entrega IS NOT NULL
  LOOP
    -- Extraer path del storage de Supabase
    -- Formato típico: https://xxx.supabase.co/storage/v1/object/public/imagenes/albaranes/xxx.jpg
    IF v_foto_url LIKE '%/storage/v1/object/public/imagenes/%' THEN
      v_foto_path := SUBSTRING(v_foto_url FROM 'imagenes/(.*)$');
      
      -- Eliminar archivo del storage
      BEGIN
        PERFORM storage.delete_object('imagenes', v_foto_path);
      EXCEPTION WHEN OTHERS THEN
        -- Continuar aunque falle el borrado de una foto
        RAISE NOTICE 'Error eliminando foto: %', v_foto_path;
      END;
    END IF;
    
    v_count := v_count + 1;
  END LOOP;

  -- Limpiar referencias en la BD
  UPDATE albaranes 
  SET foto_entrega = NULL, foto_fecha = NULL
  WHERE foto_fecha IS NOT NULL 
  AND foto_fecha < NOW() - INTERVAL '4 months';

  RETURN QUERY SELECT v_count;
END;
$$;

COMMENT ON FUNCTION limpiar_fotos_albaranes_antiguas() IS 
'Limpia fotos de albaranes con más de 4 meses de antigüedad del storage y la BD';

-- ============================================
-- Vista para monitorear fotos por eliminar
-- ============================================

CREATE OR REPLACE VIEW fotos_albaranes_proximas_eliminar AS
SELECT 
  id,
  numero_albaran,
  tipo,
  foto_entrega,
  foto_fecha,
  AGE(NOW(), foto_fecha) as antiguedad,
  (NOW() - INTERVAL '4 months' - foto_fecha) as dias_hasta_eliminar
FROM albaranes
WHERE foto_fecha IS NOT NULL
AND foto_fecha < NOW() - INTERVAL '3 months 15 days' -- Avisar 15 días antes
ORDER BY foto_fecha ASC;

COMMENT ON VIEW fotos_albaranes_proximas_eliminar IS 
'Muestra albaranes con fotos que serán eliminadas pronto (quedan menos de 15 días)';

-- ============================================
-- Política RLS para fotos de albaranes
-- ============================================

-- Permitir que cualquier usuario autenticado pueda actualizar la foto de un albarán
-- (ya que las políticas existentes de albaranes se aplicarán)

-- Mensaje de confirmación
DO $$ 
BEGIN 
  RAISE NOTICE 'Script 30 completado: Sistema de fotos para albaranes añadido';
END $$;

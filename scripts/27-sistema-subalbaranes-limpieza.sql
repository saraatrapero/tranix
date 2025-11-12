-- ================================================
-- SISTEMA DE SUBALBARANES PARA LIMPIEZAS
-- ================================================
-- Los albaranes ahora pueden tener un albaran_padre_id
-- Estructura:
--   Pedido → Albarán Principal (entrega/recogida)
--   Pedido → Subalbaranes (uno por cada limpieza)

-- 1. Agregar columna para subalbaranes
ALTER TABLE albaranes 
ADD COLUMN IF NOT EXISTS albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS es_subalbaran BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS numero_limpieza INTEGER;

-- Índice para búsquedas rápidas
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);

-- 2. Función mejorada para crear albaranes con subalbaranes de limpieza
CREATE OR REPLACE FUNCTION crear_albaranes_con_limpiezas(pedido_uuid UUID)
RETURNS TABLE(
  albaran_entrega_id UUID,
  albaran_recogida_id UUID,
  subalbaranes_limpieza_ids UUID[]
) AS $$
DECLARE
  albaran_entrega UUID;
  albaran_recogida UUID;
  cantidad_limpiezas INTEGER;
  subalbaran_id UUID;
  subalbaranes_ids UUID[] := ARRAY[]::UUID[];
  i INTEGER;
  pedido_record RECORD;
BEGIN
  -- Obtener datos del pedido
  SELECT * INTO pedido_record
  FROM pedidos
  WHERE id = pedido_uuid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado: %', pedido_uuid;
  END IF;

  -- 1. Crear albarán de ENTREGA (principal)
  INSERT INTO albaranes (
    pedido_id,
    tipo,
    estado,
    fecha_entrega,
    direccion_entrega,
    responsable_entrega,
    observaciones,
    es_subalbaran
  ) VALUES (
    pedido_uuid,
    'entrega',
    'pendiente',
    pedido_record.fecha_inicio,
    pedido_record.direccion_entrega,
    NULL,
    'Albarán de entrega principal',
    false
  ) RETURNING id INTO albaran_entrega;

  -- 2. Crear albarán de RECOGIDA (principal)
  INSERT INTO albaranes (
    pedido_id,
    tipo,
    estado,
    fecha_entrega,
    direccion_entrega,
    responsable_entrega,
    observaciones,
    es_subalbaran
  ) VALUES (
    pedido_uuid,
    'recogida',
    'pendiente',
    pedido_record.fecha_fin,
    pedido_record.direccion_entrega,
    NULL,
    'Albarán de recogida principal',
    false
  ) RETURNING id INTO albaran_recogida;

  -- 3. Buscar si hay extras de limpieza
  SELECT cantidad INTO cantidad_limpiezas
  FROM extras_pedido
  WHERE pedido_id = pedido_uuid
    AND nombre ILIKE '%limpieza%'
    AND tipo_extra_id = '11111111-1111-1111-1111-111111111111' -- ID fijo de limpieza
  LIMIT 1;

  -- 4. Crear un subalbarán por cada limpieza
  IF cantidad_limpiezas IS NOT NULL AND cantidad_limpiezas > 0 THEN
    FOR i IN 1..cantidad_limpiezas LOOP
      INSERT INTO albaranes (
        pedido_id,
        tipo,
        estado,
        fecha_entrega,
        direccion_entrega,
        responsable_entrega,
        observaciones,
        es_subalbaran,
        albaran_padre_id,
        numero_limpieza
      ) VALUES (
        pedido_uuid,
        'limpieza',
        'pendiente',
        pedido_record.fecha_inicio + (i * INTERVAL '7 days'), -- Distribuir en el tiempo
        pedido_record.direccion_entrega,
        NULL,
        'Limpieza ' || i || ' de ' || cantidad_limpiezas,
        true,
        albaran_entrega, -- Vincular al albarán de entrega como padre
        i
      ) RETURNING id INTO subalbaran_id;

      -- Agregar al array de IDs
      subalbaranes_ids := array_append(subalbaranes_ids, subalbaran_id);
    END LOOP;
  END IF;

  -- Retornar todos los IDs creados
  RETURN QUERY SELECT albaran_entrega, albaran_recogida, subalbaranes_ids;
END;
$$ LANGUAGE plpgsql;

-- 5. Función para obtener albaranes con subalbaranes
CREATE OR REPLACE FUNCTION get_albaranes_con_subalbaranes(pedido_uuid UUID)
RETURNS TABLE(
  id UUID,
  tipo VARCHAR,
  estado VARCHAR,
  fecha_entrega DATE,
  es_subalbaran BOOLEAN,
  numero_limpieza INTEGER,
  observaciones TEXT,
  subalbaranes_count INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.tipo,
    a.estado,
    a.fecha_entrega,
    a.es_subalbaran,
    a.numero_limpieza,
    a.observaciones,
    (SELECT COUNT(*)::INTEGER 
     FROM albaranes sub 
     WHERE sub.albaran_padre_id = a.id) as subalbaranes_count
  FROM albaranes a
  WHERE a.pedido_id = pedido_uuid
    AND (a.es_subalbaran = false OR a.albaran_padre_id IS NULL)
  ORDER BY 
    CASE a.tipo 
      WHEN 'entrega' THEN 1
      WHEN 'recogida' THEN 2
      WHEN 'limpieza' THEN 3
      ELSE 4
    END,
    a.numero_limpieza NULLS LAST;
END;
$$ LANGUAGE plpgsql;

-- 6. Vista para ver estructura jerárquica
CREATE OR REPLACE VIEW vista_albaranes_jerarquia AS
SELECT 
  p.id as pedido_id,
  p.codigo as pedido_codigo,
  a.id as albaran_id,
  a.tipo as albaran_tipo,
  a.estado,
  a.es_subalbaran,
  a.albaran_padre_id,
  a.numero_limpieza,
  ap.tipo as padre_tipo,
  a.fecha_entrega,
  a.observaciones
FROM albaranes a
JOIN pedidos p ON a.pedido_id = p.id
LEFT JOIN albaranes ap ON a.albaran_padre_id = ap.id
ORDER BY p.id, a.es_subalbaran, a.numero_limpieza;

-- Mensaje de confirmación
SELECT '✅ Sistema de subalbaranes para limpiezas creado correctamente' as mensaje;
SELECT 'Ahora cada limpieza tendrá su propio subalbarán vinculado al albarán de entrega' as detalle;

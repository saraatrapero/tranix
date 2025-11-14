-- ================================================
-- SISTEMA DE SUBALBARANES PARA LIMPIEZAS
-- ================================================
-- Permite crear albaranes jerárquicos donde cada limpieza genera un subalbaran independiente
-- que puede ser firmado por separado para certificar que se completó el servicio.

-- ================================================
-- PASO 1: EXTENDER TABLA ALBARANES
-- ================================================
-- NOTA: Las columnas ya existen según el diagnóstico, se omiten los ALTER TABLE

-- Columnas ya existentes (comentadas para evitar errores):
-- ALTER TABLE albaranes ADD COLUMN IF NOT EXISTS albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE;
-- ALTER TABLE albaranes ADD COLUMN IF NOT EXISTS es_subalbaran BOOLEAN DEFAULT false;
-- ALTER TABLE albaranes ADD COLUMN IF NOT EXISTS numero_limpieza INTEGER;

-- Crear índices (se ejecutarán aunque ya existan)
CREATE INDEX IF NOT EXISTS idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX IF NOT EXISTS idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);

-- Asegurar que exista la secuencia usada para numerar albaranes (compatibilidad)
CREATE SEQUENCE IF NOT EXISTS albaranes_numero_seq START WITH 1;
-- ================================================
-- PASO 2: FUNCIÓN PARA CREAR ALBARANES CON LIMPIEZAS
-- ================================================
-- Esta función reemplaza la lógica manual de creación de albaranes
-- Crea automáticamente:
-- 1. Albarán de entrega (padre)
-- 2. Albarán de recogida (padre)
-- 3. N subalbaranes de limpieza (hijos del albarán de entrega)

CREATE OR REPLACE FUNCTION crear_albaranes_con_limpiezas(pedido_uuid UUID)
RETURNS TABLE(
  albaran_entrega_id UUID,
  albaran_recogida_id UUID,
  subalbaranes_limpieza_ids UUID[]
) AS $$
DECLARE
  v_pedido RECORD;
  v_numero_albaran_entrega TEXT;
  v_numero_albaran_recogida TEXT;
  v_albaran_entrega_id UUID;
  v_albaran_recogida_id UUID;
  v_cantidad_limpiezas INTEGER := 0;
  v_subalbaran_id UUID;
  v_subalbaranes_ids UUID[] := ARRAY[]::UUID[];
  v_fecha_limpieza DATE;
  v_numero_subalbaran TEXT;
  i INTEGER;
BEGIN
  -- Obtener datos del pedido
  SELECT * INTO v_pedido
  FROM pedidos
  WHERE id = pedido_uuid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado: %', pedido_uuid;
  END IF;

  -- Verificar si hay extras de limpieza
  SELECT COALESCE(SUM(cantidad), 0) INTO v_cantidad_limpiezas
  FROM extras_pedido
  WHERE pedido_id = pedido_uuid
    AND tipo_extra_id = '11111111-1111-1111-1111-111111111111'; -- ID fijo de Limpieza

  -- Generar números de albarán únicos
  v_numero_albaran_entrega := 'ALB-' || TO_CHAR(NOW(), 'YYYY') || '-' || 
    LPAD(NEXTVAL('albaranes_numero_seq')::TEXT, 6, '0') || '-E';
  v_numero_albaran_recogida := 'ALB-' || TO_CHAR(NOW(), 'YYYY') || '-' || 
    LPAD(NEXTVAL('albaranes_numero_seq')::TEXT, 6, '0') || '-R';

  -- CREAR ALBARÁN DE ENTREGA (padre)
  INSERT INTO albaranes (
    numero_albaran,
    pedido_id,
    tipo,
    fecha_emision,
    fecha_entrega,
    direccion_entrega,
    estado,
    observaciones,
    es_subalbaran,
    albaran_padre_id
  ) VALUES (
    v_numero_albaran_entrega,
    pedido_uuid,
    'entrega',
    NOW(),
    v_pedido.fecha_inicio,
    v_pedido.ubicacion_entrega,
    'pendiente',
    'Albarán de entrega principal',
    false,
    NULL
  ) RETURNING id INTO v_albaran_entrega_id;

  -- CREAR ALBARÁN DE RECOGIDA (padre)
  INSERT INTO albaranes (
    numero_albaran,
    pedido_id,
    tipo,
    fecha_emision,
    fecha_entrega,
    direccion_entrega,
    estado,
    observaciones,
    es_subalbaran,
    albaran_padre_id
  ) VALUES (
    v_numero_albaran_recogida,
    pedido_uuid,
    'recogida',
    NOW(),
    v_pedido.fecha_fin,
    v_pedido.ubicacion_recogida,
    'pendiente',
    'Albarán de recogida principal',
    false,
    NULL
  ) RETURNING id INTO v_albaran_recogida_id;

  -- CREAR SUBALBARANES DE LIMPIEZA (hijos del albarán de entrega)
  IF v_cantidad_limpiezas > 0 THEN
    FOR i IN 1..v_cantidad_limpiezas LOOP
      -- Calcular fecha de limpieza (espaciadas cada 7 días desde fecha_inicio)
      v_fecha_limpieza := v_pedido.fecha_inicio + ((i - 1) * INTERVAL '7 days');
      
      -- Generar número único para el subalbaran
      v_numero_subalbaran := v_numero_albaran_entrega || '-L' || i;
      
      -- Crear subalbaran
      INSERT INTO albaranes (
        numero_albaran,
        pedido_id,
        tipo,
        fecha_emision,
        fecha_entrega,
        direccion_entrega,
        estado,
        observaciones,
        es_subalbaran,
        albaran_padre_id,
        numero_limpieza
      ) VALUES (
        v_numero_subalbaran,
        pedido_uuid,
        'entrega',
        NOW(),
        v_fecha_limpieza,
        v_pedido.ubicacion_entrega,
        'pendiente',
        'Limpieza #' || i || ' del pedido',
        true,
        v_albaran_entrega_id,
        i
      ) RETURNING id INTO v_subalbaran_id;
      
      -- Agregar a array de IDs
      v_subalbaranes_ids := array_append(v_subalbaranes_ids, v_subalbaran_id);
    END LOOP;
  END IF;

  -- Retornar IDs creados
  RETURN QUERY SELECT 
    v_albaran_entrega_id,
    v_albaran_recogida_id,
    v_subalbaranes_ids;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 3: FUNCIÓN PARA OBTENER ALBARANES CON JERARQUÍA
-- ================================================
-- Facilita la consulta de albaranes con sus subalbaranes

CREATE OR REPLACE FUNCTION get_albaranes_con_subalbaranes(pedido_uuid UUID)
RETURNS TABLE(
  albaran_id UUID,
  numero_albaran TEXT,
  tipo TEXT,
  es_subalbaran BOOLEAN,
  albaran_padre_id UUID,
  numero_limpieza INTEGER,
  subalbaranes JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.numero_albaran,
    a.tipo,
    a.es_subalbaran,
    a.albaran_padre_id,
    a.numero_limpieza,
    (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', sub.id,
          'numero_albaran', sub.numero_albaran,
          'tipo', sub.tipo,
          'fecha_entrega', sub.fecha_entrega,
          'estado', sub.estado,
          'firma_cliente', sub.firma_cliente,
          'numero_limpieza', sub.numero_limpieza
        )
      ), '[]'::jsonb)
      FROM albaranes sub
      WHERE sub.albaran_padre_id = a.id
    ) as subalbaranes
  FROM albaranes a
  WHERE a.pedido_id = pedido_uuid
    AND a.es_subalbaran = false
  ORDER BY a.fecha_emision;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 4: VISTA PARA CONSULTAS RÁPIDAS
-- ================================================
-- Vista que muestra la jerarquía de albaranes de forma clara

-- Eliminar vista si existe para evitar conflictos
DROP VIEW IF EXISTS vista_albaranes_jerarquia CASCADE;

CREATE VIEW vista_albaranes_jerarquia AS
SELECT 
  a.id,
  a.numero_albaran,
  a.tipo,
  a.pedido_id,
  a.fecha_emision,
  a.fecha_entrega,
  a.estado,
  a.firma_cliente,
  a.es_subalbaran,
  a.albaran_padre_id,
  a.numero_limpieza,
  CASE 
    WHEN a.es_subalbaran THEN 'Limpieza #' || a.numero_limpieza
    ELSE 'Albarán Principal'
  END as descripcion_tipo,
  padre.numero_albaran as numero_albaran_padre
FROM albaranes a
LEFT JOIN albaranes padre ON a.albaran_padre_id = padre.id
ORDER BY 
  COALESCE(a.albaran_padre_id, a.id), 
  a.es_subalbaran, 
  a.numero_limpieza;

-- ================================================
-- MENSAJES DE CONFIRMACIÓN
-- ================================================

SELECT 
  '✅ Sistema de subalbaranes instalado correctamente' as mensaje,
  'Se agregaron columnas: albaran_padre_id, es_subalbaran, numero_limpieza' as cambios_tabla,
  'Función crear_albaranes_con_limpiezas() creada' as funcion_1,
  'Función get_albaranes_con_subalbaranes() creada' as funcion_2,
  'Vista vista_albaranes_jerarquia creada' as vista,
  'Cada limpieza ahora genera un subalbaran que se puede firmar independientemente' as info;

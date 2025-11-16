-- ================================================
-- CORRECCION: Actualizar funcion crear_albaranes_completos
-- ================================================

-- Actualizar la funcion para usar las columnas correctas de ubicacion
CREATE OR REPLACE FUNCTION crear_albaranes_completos(pedido_uuid UUID)
RETURNS TABLE(
  albaran_entrega_id UUID,
  albaran_recogida_id UUID,
  subalbaranes_ids UUID[],
  total_subalbaranes INTEGER
) AS $$
DECLARE
  v_pedido RECORD;
  v_numero_albaran_entrega TEXT;
  v_numero_albaran_recogida TEXT;
  v_albaran_entrega_id UUID;
  v_albaran_recogida_id UUID;
  v_subalbaran_id UUID;
  v_subalbaranes_ids UUID[] := ARRAY[]::UUID[];
  v_numero_subalbaran TEXT;
  v_extra RECORD;
  v_contador_subalbaranes INTEGER := 0;
  v_fecha_servicio DATE;
  i INTEGER;
BEGIN
  -- Obtener datos del pedido
  SELECT * INTO v_pedido
  FROM pedidos
  WHERE id = pedido_uuid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado: %', pedido_uuid;
  END IF;

  -- Generar numeros de albaran unicos
  v_numero_albaran_entrega := 'ALB-' || TO_CHAR(NOW(), 'YYYY') || '-' ||
    LPAD(NEXTVAL('albaranes_numero_seq')::TEXT, 6, '0') || '-E';
  v_numero_albaran_recogida := 'ALB-' || TO_CHAR(NOW(), 'YYYY') || '-' ||
    LPAD(NEXTVAL('albaranes_numero_seq')::TEXT, 6, '0') || '-R';

  -- CREAR ALBARAN DE ENTREGA (padre)
  INSERT INTO albaranes (
    numero_albaran,
    pedido_id,
    tipo,
    fecha_emision,
    fecha_entrega,
    direccion_entrega,
    estado,
    observaciones
  ) VALUES (
    v_numero_albaran_entrega,
    pedido_uuid,
    'entrega',
    NOW(),
    v_pedido.fecha_inicio,
    COALESCE(v_pedido.calle || ', ' || v_pedido.codigo_postal || ', ' || v_pedido.ciudad, 'Direccion no especificada'),
    'pendiente',
    'Albaran de entrega principal'
  ) RETURNING id INTO v_albaran_entrega_id;

  -- CREAR ALBARAN DE RECOGIDA (padre)
  INSERT INTO albaranes (
    numero_albaran,
    pedido_id,
    tipo,
    fecha_emision,
    fecha_entrega,
    direccion_entrega,
    estado,
    observaciones
  ) VALUES (
    v_numero_albaran_recogida,
    pedido_uuid,
    'recogida',
    NOW(),
    v_pedido.fecha_fin,
    COALESCE(v_pedido.calle || ', ' || v_pedido.codigo_postal || ', ' || v_pedido.ciudad, 'Direccion no especificada'),
    'pendiente',
    'Albaran de recogida principal'
  ) RETURNING id INTO v_albaran_recogida_id;

  -- CREAR SUBALBARANES PARA CADA EXTRA DEL PEDIDO
  FOR v_extra IN
    SELECT
      ep.id,
      ep.tipo_extra_id,
      ep.nombre as tipo_extra,
      ep.cantidad,
      ep.descripcion,
      ep.precio_unitario as precio_base,
      ep.subtotal
    FROM extras_pedido ep
    WHERE ep.pedido_id = pedido_uuid
    ORDER BY
      CASE ep.nombre
        WHEN 'Transporte de ida' THEN 1
        WHEN 'Montaje' THEN 2
        WHEN 'Limpieza post-evento' THEN 3
        WHEN 'Desmontaje' THEN 4
        WHEN 'Transporte de vuelta' THEN 5
        ELSE 6
      END
  LOOP
    -- Para cada cantidad del extra, crear un subalbaran
    FOR i IN 1..COALESCE(v_extra.cantidad, 1) LOOP
      v_contador_subalbaranes := v_contador_subalbaranes + 1;

      -- Calcular fecha del servicio segun tipo de extra
      IF v_extra.tipo_extra IN ('Transporte de ida', 'Montaje') THEN
        -- Servicios al inicio
        v_fecha_servicio := v_pedido.fecha_inicio;
      ELSIF v_extra.tipo_extra IN ('Desmontaje', 'Transporte de vuelta') THEN
        -- Servicios al final
        v_fecha_servicio := v_pedido.fecha_fin;
      ELSIF v_extra.tipo_extra = 'Limpieza post-evento' THEN
        -- Limpiezas espaciadas cada 7 dias
        v_fecha_servicio := v_pedido.fecha_inicio + ((i - 1) * INTERVAL '7 days');
      ELSE
        -- Otros servicios en fecha de inicio
        v_fecha_servicio := v_pedido.fecha_inicio;
      END IF;

      -- Generar numero unico para el subalbaran
      v_numero_subalbaran := v_numero_albaran_entrega || '-S' || v_contador_subalbaranes;

      -- Crear subalbaran basico
      INSERT INTO albaranes (
        numero_albaran,
        pedido_id,
        tipo,
        fecha_emision,
        fecha_entrega,
        direccion_entrega,
        estado,
        observaciones
      ) VALUES (
        v_numero_subalbaran,
        pedido_uuid,
        CASE
          WHEN v_extra.tipo_extra IN ('Desmontaje', 'Transporte de vuelta') THEN 'recogida'
          ELSE 'entrega'
        END,
        NOW(),
        v_fecha_servicio,
        COALESCE(v_pedido.calle || ', ' || v_pedido.codigo_postal || ', ' || v_pedido.ciudad, 'Direccion no especificada'),
        'pendiente',
        CASE
          WHEN v_extra.tipo_extra = 'Limpieza post-evento' THEN 'Limpieza #' || i
          WHEN v_extra.tipo_extra = 'Transporte de ida' THEN 'Transporte de ida'
          WHEN v_extra.tipo_extra = 'Transporte de vuelta' THEN 'Transporte de vuelta'
          WHEN v_extra.tipo_extra = 'Montaje' THEN 'Montaje'
          WHEN v_extra.tipo_extra = 'Desmontaje' THEN 'Desmontaje'
          WHEN v_extra.tipo_extra = 'Personal adicional' THEN 'Personal adicional'
          WHEN v_extra.tipo_extra = 'Seguro' THEN 'Seguro'
          ELSE COALESCE(v_extra.descripcion, v_extra.tipo_extra)
        END
      ) RETURNING id INTO v_subalbaran_id;

      -- Agregar a array de IDs
      v_subalbaranes_ids := array_append(v_subalbaranes_ids, v_subalbaran_id);
    END LOOP;
  END LOOP;

  -- Retornar IDs creados
  RETURN QUERY SELECT
    v_albaran_entrega_id,
    v_albaran_recogida_id,
    v_subalbaranes_ids,
    v_contador_subalbaranes;
END;
$$ LANGUAGE plpgsql;

SELECT 'Funcion crear_albaranes_completos corregida' as status;

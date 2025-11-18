-- ================================================
-- SCRIPT SIMPLIFICADO PARA CORREGIR ALBARANES
-- ================================================

-- Primero verificar que la tabla albaranes existe
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'albaranes') THEN
        RAISE EXCEPTION 'La tabla albaranes no existe. Ejecuta primero los scripts de creacion de tablas.';
    END IF;
END $$;

-- Agregar columna pedido_id si no existe
ALTER TABLE albaranes ADD COLUMN IF NOT EXISTS pedido_id UUID REFERENCES pedidos(id) ON DELETE CASCADE;

-- Crear secuencia si no existe
CREATE SEQUENCE IF NOT EXISTS albaranes_numero_seq START WITH 1;

-- Crear funcion simplificada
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
  v_subalbaranes_ids UUID[] := ARRAY[]::UUID[];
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

  -- CREAR ALBARAN DE ENTREGA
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

  -- CREAR ALBARAN DE RECOGIDA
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

  -- Retornar IDs creados (sin subalbaranes por ahora)
  RETURN QUERY SELECT
    v_albaran_entrega_id,
    v_albaran_recogida_id,
    v_subalbaranes_ids,
    0;
END;
$$ LANGUAGE plpgsql;

SELECT 'Funcion crear_albaranes_completos simplificada creada correctamente' as status;

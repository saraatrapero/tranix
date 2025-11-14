-- ================================================
-- MEJORA DEL SISTEMA DE SUBALBARANES
-- ================================================
-- Expande el sistema para crear subalbaranes para TODOS los extras
-- (limpieza, transporte, montaje, desmontaje, personal, seguro, etc.)
-- Cada extra genera un subalbaran que debe ser firmado independientemente

-- ================================================
-- PASO 1: EXPANDIR COLUMNAS DE ALBARANES
-- ================================================

-- Agregar columna para tipo de servicio del subalbaran
ALTER TABLE albaranes 
ADD COLUMN IF NOT EXISTS tipo_servicio TEXT;

COMMENT ON COLUMN albaranes.tipo_servicio IS 'Tipo de servicio del subalbaran: limpieza, transporte_ida, transporte_vuelta, montaje, desmontaje, personal, seguro, etc.';

-- Crear índice
CREATE INDEX IF NOT EXISTS idx_albaranes_tipo_servicio ON albaranes(tipo_servicio);

-- Asegurar que exista la secuencia usada para numerar albaranes
-- (algunas instalaciones antiguas pueden no tenerla; la función usa NEXTVAL sobre esta secuencia)
CREATE SEQUENCE IF NOT EXISTS albaranes_numero_seq START WITH 1;

-- Asegurar columnas de jerarquía y metadatos en tabla albaranes
ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE;

ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS es_subalbaran BOOLEAN DEFAULT false;

ALTER TABLE albaranes
  ADD COLUMN IF NOT EXISTS numero_limpieza INTEGER;

-- ================================================
-- PASO 2: FUNCIÓN MEJORADA PARA CREAR ALBARANES CON TODOS LOS EXTRAS
-- ================================================

DROP FUNCTION IF EXISTS crear_albaranes_con_limpiezas(UUID);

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
    albaran_padre_id,
    tipo_servicio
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
    NULL,
    'entrega'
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
    albaran_padre_id,
    tipo_servicio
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
    NULL,
    'recogida'
  ) RETURNING id INTO v_albaran_recogida_id;

  -- CREAR SUBALBARANES PARA CADA EXTRA DEL PEDIDO
  FOR v_extra IN 
    SELECT 
      ep.id,
      ep.tipo_extra,
      ep.cantidad,
      ep.descripcion,
      ep.precio_base,
      ep.subtotal
    FROM extras_pedido ep
    WHERE ep.pedido_id = pedido_uuid
    ORDER BY 
      CASE ep.tipo_extra
        WHEN 'transporte_ida' THEN 1
        WHEN 'montaje' THEN 2
        WHEN 'limpieza' THEN 3
        WHEN 'desmontaje' THEN 4
        WHEN 'transporte_vuelta' THEN 5
        ELSE 6
      END
  LOOP
    -- Para cada cantidad del extra, crear un subalbaran
    FOR i IN 1..COALESCE(v_extra.cantidad, 1) LOOP
      v_contador_subalbaranes := v_contador_subalbaranes + 1;
      
      -- Calcular fecha del servicio según tipo de extra
      IF v_extra.tipo_extra IN ('transporte_ida', 'montaje') THEN
        -- Servicios al inicio
        v_fecha_servicio := v_pedido.fecha_inicio;
      ELSIF v_extra.tipo_extra IN ('desmontaje', 'transporte_vuelta') THEN
        -- Servicios al final
        v_fecha_servicio := v_pedido.fecha_fin;
      ELSIF v_extra.tipo_extra = 'limpieza' THEN
        -- Limpiezas espaciadas cada 7 días
        v_fecha_servicio := v_pedido.fecha_inicio + ((i - 1) * INTERVAL '7 days');
      ELSE
        -- Otros servicios en fecha de inicio
        v_fecha_servicio := v_pedido.fecha_inicio;
      END IF;
      
      -- Generar número único para el subalbaran
      v_numero_subalbaran := v_numero_albaran_entrega || '-S' || v_contador_subalbaranes;
      
      -- Determinar el albaran padre según el tipo de servicio
      DECLARE
        v_padre_id UUID;
      BEGIN
        IF v_extra.tipo_extra IN ('desmontaje', 'transporte_vuelta') THEN
          v_padre_id := v_albaran_recogida_id;
        ELSE
          v_padre_id := v_albaran_entrega_id;
        END IF;
        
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
          numero_limpieza,
          tipo_servicio
        ) VALUES (
          v_numero_subalbaran,
          pedido_uuid,
          CASE 
            WHEN v_extra.tipo_extra IN ('desmontaje', 'transporte_vuelta') THEN 'recogida'
            ELSE 'entrega'
          END,
          NOW(),
          v_fecha_servicio,
          CASE 
            WHEN v_extra.tipo_extra IN ('desmontaje', 'transporte_vuelta') THEN v_pedido.ubicacion_recogida
            ELSE v_pedido.ubicacion_entrega
          END,
          'pendiente',
          CASE 
            WHEN v_extra.tipo_extra = 'limpieza' THEN 'Limpieza #' || i
            WHEN v_extra.tipo_extra = 'transporte_ida' THEN 'Transporte de ida'
            WHEN v_extra.tipo_extra = 'transporte_vuelta' THEN 'Transporte de vuelta'
            WHEN v_extra.tipo_extra = 'montaje' THEN 'Montaje'
            WHEN v_extra.tipo_extra = 'desmontaje' THEN 'Desmontaje'
            WHEN v_extra.tipo_extra = 'personal' THEN 'Personal adicional'
            WHEN v_extra.tipo_extra = 'seguro' THEN 'Seguro'
            ELSE COALESCE(v_extra.descripcion, v_extra.tipo_extra)
          END,
          true,
          v_padre_id,
          CASE WHEN v_extra.tipo_extra = 'limpieza' THEN i ELSE NULL END,
          v_extra.tipo_extra
        ) RETURNING id INTO v_subalbaran_id;
        
        -- Agregar a array de IDs
        v_subalbaranes_ids := array_append(v_subalbaranes_ids, v_subalbaran_id);
      END;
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

COMMENT ON FUNCTION crear_albaranes_completos IS 'Crea albaranes padre (entrega y recogida) y subalbaranes para TODOS los extras del pedido';

-- ================================================
-- PASO 3: FUNCIÓN PARA CALCULAR ESTADO DEL ALBARÁN PADRE
-- ================================================

CREATE OR REPLACE FUNCTION calcular_estado_albaran_padre(albaran_padre_uuid UUID)
RETURNS TEXT AS $$
DECLARE
  v_total_subalbaranes INTEGER;
  v_subalbaranes_firmados INTEGER;
  v_subalbaranes_pendientes INTEGER;
BEGIN
  -- Contar total de subalbaranes
  SELECT COUNT(*) INTO v_total_subalbaranes
  FROM albaranes
  WHERE albaran_padre_id = albaran_padre_uuid;
  
  -- Si no tiene subalbaranes, retornar estado actual del albarán
  IF v_total_subalbaranes = 0 THEN
    RETURN (SELECT estado FROM albaranes WHERE id = albaran_padre_uuid);
  END IF;
  
  -- Contar subalbaranes firmados
  SELECT COUNT(*) INTO v_subalbaranes_firmados
  FROM albaranes
  WHERE albaran_padre_id = albaran_padre_uuid
    AND firma_cliente IS NOT NULL;
  
  -- Calcular pendientes
  v_subalbaranes_pendientes := v_total_subalbaranes - v_subalbaranes_firmados;
  
  -- Determinar estado
  IF v_subalbaranes_firmados = 0 THEN
    RETURN 'pendiente';
  ELSIF v_subalbaranes_pendientes = 0 THEN
    RETURN 'completado';
  ELSE
    RETURN 'parcial';
  END IF;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION calcular_estado_albaran_padre IS 'Calcula el estado de un albarán padre basado en el estado de sus subalbaranes: pendiente (0% firmado), parcial (1-99% firmado), completado (100% firmado)';

-- ================================================
-- PASO 4: TRIGGER PARA ACTUALIZAR ESTADO DEL PADRE AL FIRMAR SUBALBARAN
-- ================================================

CREATE OR REPLACE FUNCTION actualizar_estado_padre_al_firmar()
RETURNS TRIGGER AS $$
BEGIN
  -- Solo actualizar si es un subalbaran y tiene firma
  IF NEW.es_subalbaran AND NEW.albaran_padre_id IS NOT NULL AND NEW.firma_cliente IS NOT NULL THEN
    UPDATE albaranes
    SET estado = calcular_estado_albaran_padre(NEW.albaran_padre_id),
        updated_at = NOW()
    WHERE id = NEW.albaran_padre_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_actualizar_estado_padre ON albaranes;

CREATE TRIGGER trigger_actualizar_estado_padre
  AFTER INSERT OR UPDATE OF firma_cliente
  ON albaranes
  FOR EACH ROW
  EXECUTE FUNCTION actualizar_estado_padre_al_firmar();

COMMENT ON TRIGGER trigger_actualizar_estado_padre ON albaranes IS 'Actualiza automáticamente el estado del albarán padre cuando se firma un subalbaran';

-- ================================================
-- PASO 5: VISTA MEJORADA PARA JERARQUÍA
-- ================================================

DROP VIEW IF EXISTS vista_albaranes_jerarquia;

CREATE OR REPLACE VIEW vista_albaranes_jerarquia AS
SELECT 
  a.id,
  a.numero_albaran,
  a.tipo,
  a.tipo_servicio,
  a.pedido_id,
  a.fecha_emision,
  a.fecha_entrega,
  a.estado,
  a.firma_cliente,
  a.es_subalbaran,
  a.albaran_padre_id,
  a.numero_limpieza,
  CASE 
    WHEN a.es_subalbaran AND a.tipo_servicio = 'limpieza' THEN '🧹 Limpieza #' || a.numero_limpieza
    WHEN a.es_subalbaran AND a.tipo_servicio = 'transporte_ida' THEN '🚚 Transporte Ida'
    WHEN a.es_subalbaran AND a.tipo_servicio = 'transporte_vuelta' THEN '🚚 Transporte Vuelta'
    WHEN a.es_subalbaran AND a.tipo_servicio = 'montaje' THEN '🔧 Montaje'
    WHEN a.es_subalbaran AND a.tipo_servicio = 'desmontaje' THEN '🔧 Desmontaje'
    WHEN a.es_subalbaran AND a.tipo_servicio = 'personal' THEN '👷 Personal'
    WHEN a.es_subalbaran AND a.tipo_servicio = 'seguro' THEN '🛡️ Seguro'
    WHEN a.tipo = 'entrega' THEN '📦 Albarán Entrega'
    WHEN a.tipo = 'recogida' THEN '📦 Albarán Recogida'
    ELSE 'Albarán'
  END as descripcion_tipo,
  padre.numero_albaran as numero_albaran_padre,
  (
    SELECT COUNT(*)
    FROM albaranes sub
    WHERE sub.albaran_padre_id = a.id
  ) as total_subalbaranes,
  (
    SELECT COUNT(*)
    FROM albaranes sub
    WHERE sub.albaran_padre_id = a.id
      AND sub.firma_cliente IS NOT NULL
  ) as subalbaranes_firmados
FROM albaranes a
LEFT JOIN albaranes padre ON a.albaran_padre_id = padre.id
ORDER BY 
  COALESCE(a.albaran_padre_id, a.id), 
  a.es_subalbaran, 
  CASE a.tipo_servicio
    WHEN 'transporte_ida' THEN 1
    WHEN 'montaje' THEN 2
    WHEN 'limpieza' THEN 3
    WHEN 'desmontaje' THEN 4
    WHEN 'transporte_vuelta' THEN 5
    ELSE 6
  END,
  a.numero_limpieza;

COMMENT ON VIEW vista_albaranes_jerarquia IS 'Vista jerárquica de albaranes con información de progreso de firmas de subalbaranes';

-- ================================================
-- PASO 6: FUNCIÓN AUXILIAR PARA FRONTEND
-- ================================================

CREATE OR REPLACE FUNCTION get_resumen_albaran(albaran_uuid UUID)
RETURNS JSON AS $$
DECLARE
  v_albaran RECORD;
  v_subalbaranes JSON;
  v_progreso RECORD;
BEGIN
  -- Obtener datos del albarán
  SELECT * INTO v_albaran
  FROM albaranes
  WHERE id = albaran_uuid;
  
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Albarán no encontrado');
  END IF;
  
  -- Si es un albarán padre, obtener subalbaranes
  IF NOT v_albaran.es_subalbaran THEN
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN firma_cliente IS NOT NULL THEN 1 ELSE 0 END) as firmados,
      json_agg(
        json_build_object(
          'id', id,
          'numero_albaran', numero_albaran,
          'tipo_servicio', tipo_servicio,
          'fecha_entrega', fecha_entrega,
          'estado', estado,
          'firma_cliente', CASE WHEN firma_cliente IS NOT NULL THEN true ELSE false END,
          'numero_limpieza', numero_limpieza
        )
        ORDER BY 
          CASE tipo_servicio
            WHEN 'transporte_ida' THEN 1
            WHEN 'montaje' THEN 2
            WHEN 'limpieza' THEN 3
            WHEN 'desmontaje' THEN 4
            WHEN 'transporte_vuelta' THEN 5
            ELSE 6
          END,
          numero_limpieza
      ) as lista
    INTO v_progreso
    FROM albaranes
    WHERE albaran_padre_id = albaran_uuid;
    
    v_subalbaranes := json_build_object(
      'total', COALESCE(v_progreso.total, 0),
      'firmados', COALESCE(v_progreso.firmados, 0),
      'pendientes', COALESCE(v_progreso.total, 0) - COALESCE(v_progreso.firmados, 0),
      'porcentaje', CASE 
        WHEN COALESCE(v_progreso.total, 0) = 0 THEN 0
        ELSE ROUND((COALESCE(v_progreso.firmados, 0)::NUMERIC / v_progreso.total) * 100, 2)
      END,
      'lista', COALESCE(v_progreso.lista, '[]'::json)
    );
  ELSE
    v_subalbaranes := NULL;
  END IF;
  
  -- Retornar resumen completo
  RETURN json_build_object(
    'id', v_albaran.id,
    'numero_albaran', v_albaran.numero_albaran,
    'tipo', v_albaran.tipo,
    'tipo_servicio', v_albaran.tipo_servicio,
    'es_subalbaran', v_albaran.es_subalbaran,
    'estado', v_albaran.estado,
    'fecha_entrega', v_albaran.fecha_entrega,
    'firma_cliente', CASE WHEN v_albaran.firma_cliente IS NOT NULL THEN true ELSE false END,
    'subalbaranes', v_subalbaranes
  );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_resumen_albaran IS 'Devuelve un resumen completo de un albarán incluyendo progreso de subalbaranes si es un albarán padre';

-- ================================================
-- MENSAJES DE CONFIRMACIÓN
-- ================================================

DO $$ 
BEGIN 
  RAISE NOTICE '✅ Sistema de subalbaranes mejorado instalado correctamente';
  RAISE NOTICE '📋 Cambios realizados:';
  RAISE NOTICE '   - Columna tipo_servicio agregada';
  RAISE NOTICE '   - Función crear_albaranes_completos() creada (reemplaza crear_albaranes_con_limpiezas)';
  RAISE NOTICE '   - Función calcular_estado_albaran_padre() creada';
  RAISE NOTICE '   - Trigger trigger_actualizar_estado_padre creado';
  RAISE NOTICE '   - Vista vista_albaranes_jerarquia actualizada';
  RAISE NOTICE '   - Función get_resumen_albaran() creada';
  RAISE NOTICE '🎯 Ahora TODOS los extras generan subalbaranes independientes';
  RAISE NOTICE '🔴 Estado padre = ROJO (pendiente) hasta que 100%% subalbaranes firmados';
  RAISE NOTICE '🟢 Estado padre = VERDE (completado) cuando todos los subalbaranes están firmados';
  RAISE NOTICE '🟡 Estado padre = AMARILLO (parcial) cuando algunos están firmados';
END $$;

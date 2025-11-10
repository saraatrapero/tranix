-- ================================================
-- SISTEMA DE FACTURACIÓN RECURRENTE
-- ================================================
-- Para pedidos de más de un mes, generar facturas mensuales automáticamente

-- 1. TABLA DE CONFIGURACIÓN DE FACTURACIÓN RECURRENTE
CREATE TABLE IF NOT EXISTS facturacion_recurrente (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  activa BOOLEAN DEFAULT true,
  frecuencia VARCHAR(50) DEFAULT 'mensual', -- 'mensual', 'quincenal', 'semanal'
  dia_facturacion INTEGER DEFAULT 1, -- Día del mes para facturar (1-28)
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  fecha_proxima_factura DATE,
  fecha_ultima_factura DATE,
  cantidad_facturas_generadas INTEGER DEFAULT 0,
  notas TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. TABLA DE FACTURAS RECURRENTES GENERADAS
CREATE TABLE IF NOT EXISTS facturas_recurrentes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  facturacion_recurrente_id UUID NOT NULL REFERENCES facturacion_recurrente(id) ON DELETE CASCADE,
  factura_id UUID REFERENCES facturas(id) ON DELETE SET NULL,
  pedido_id UUID NOT NULL REFERENCES pedidos(id),
  periodo_inicio DATE NOT NULL,
  periodo_fin DATE NOT NULL,
  estado VARCHAR(50) DEFAULT 'pendiente', -- 'pendiente', 'generada', 'error'
  fecha_generacion TIMESTAMP WITH TIME ZONE,
  subtotal DECIMAL(10,2),
  iva DECIMAL(10,2),
  total DECIMAL(10,2),
  error_mensaje TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_pedido ON facturacion_recurrente(pedido_id);
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_activa ON facturacion_recurrente(activa);
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_proxima ON facturacion_recurrente(fecha_proxima_factura);
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_facturacion ON facturas_recurrentes(facturacion_recurrente_id);
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_estado ON facturas_recurrentes(estado);

-- Función para detectar si un pedido necesita facturación recurrente
CREATE OR REPLACE FUNCTION pedido_requiere_facturacion_recurrente(pedido_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
  fecha_inicio_pedido DATE;
  fecha_fin_pedido DATE;
  dias_diferencia INTEGER;
BEGIN
  -- Obtener fechas del pedido
  SELECT fecha_inicio, fecha_fin INTO fecha_inicio_pedido, fecha_fin_pedido
  FROM pedidos
  WHERE id = pedido_uuid;

  IF fecha_inicio_pedido IS NULL OR fecha_fin_pedido IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Calcular días de diferencia
  dias_diferencia := fecha_fin_pedido - fecha_inicio_pedido;

  -- Si el pedido es de más de 30 días, requiere facturación recurrente
  RETURN dias_diferencia > 30;
END;
$$ LANGUAGE plpgsql;

-- Función para activar facturación recurrente en un pedido
CREATE OR REPLACE FUNCTION activar_facturacion_recurrente(
  pedido_uuid UUID,
  frecuencia_param VARCHAR DEFAULT 'mensual',
  dia_facturacion_param INTEGER DEFAULT 1
)
RETURNS UUID AS $$
DECLARE
  fecha_inicio_pedido DATE;
  fecha_fin_pedido DATE;
  facturacion_id UUID;
  proxima_factura DATE;
BEGIN
  -- Verificar si el pedido requiere facturación recurrente
  IF NOT pedido_requiere_facturacion_recurrente(pedido_uuid) THEN
    RAISE EXCEPTION 'El pedido no requiere facturación recurrente (menos de 30 días)';
  END IF;

  -- Obtener fechas del pedido
  SELECT fecha_inicio, fecha_fin INTO fecha_inicio_pedido, fecha_fin_pedido
  FROM pedidos
  WHERE id = pedido_uuid;

  -- Calcular fecha de próxima factura
  proxima_factura := fecha_inicio_pedido + INTERVAL '1 month';
  
  -- Ajustar al día especificado
  IF dia_facturacion_param > 0 AND dia_facturacion_param <= 28 THEN
    proxima_factura := DATE_TRUNC('month', proxima_factura) + (dia_facturacion_param - 1) * INTERVAL '1 day';
  END IF;

  -- Si la próxima factura está fuera del rango, ajustar
  IF proxima_factura > fecha_fin_pedido THEN
    proxima_factura := fecha_fin_pedido;
  END IF;

  -- Crear registro de facturación recurrente
  INSERT INTO facturacion_recurrente (
    pedido_id,
    activa,
    frecuencia,
    dia_facturacion,
    fecha_inicio,
    fecha_fin,
    fecha_proxima_factura
  ) VALUES (
    pedido_uuid,
    true,
    frecuencia_param,
    dia_facturacion_param,
    fecha_inicio_pedido,
    fecha_fin_pedido,
    proxima_factura
  ) RETURNING id INTO facturacion_id;

  RETURN facturacion_id;
END;
$$ LANGUAGE plpgsql;

-- Función para generar factura del periodo actual
CREATE OR REPLACE FUNCTION generar_factura_periodo(
  facturacion_recurrente_uuid UUID
)
RETURNS UUID AS $$
DECLARE
  factura_recurrente_id UUID;
  pedido_uuid UUID;
  fecha_inicio_periodo DATE;
  fecha_fin_periodo DATE;
  fecha_proxima DATE;
  dias_periodo INTEGER;
  subtotal_calculado DECIMAL(10,2);
  iva_calculado DECIMAL(10,2);
  total_calculado DECIMAL(10,2);
  frecuencia_config VARCHAR;
BEGIN
  -- Obtener datos de configuración
  SELECT 
    pedido_id, 
    fecha_proxima_factura, 
    frecuencia,
    fecha_fin
  INTO 
    pedido_uuid, 
    fecha_inicio_periodo, 
    frecuencia_config,
    fecha_fin_periodo
  FROM facturacion_recurrente
  WHERE id = facturacion_recurrente_uuid AND activa = true;

  IF pedido_uuid IS NULL THEN
    RAISE EXCEPTION 'Facturación recurrente no encontrada o inactiva';
  END IF;

  -- Calcular fecha fin del periodo
  IF frecuencia_config = 'mensual' THEN
    fecha_fin_periodo := fecha_inicio_periodo + INTERVAL '1 month' - INTERVAL '1 day';
  ELSIF frecuencia_config = 'quincenal' THEN
    fecha_fin_periodo := fecha_inicio_periodo + INTERVAL '15 days' - INTERVAL '1 day';
  ELSIF frecuencia_config = 'semanal' THEN
    fecha_fin_periodo := fecha_inicio_periodo + INTERVAL '7 days' - INTERVAL '1 day';
  END IF;

  -- Ajustar si excede la fecha fin del pedido
  SELECT fecha_fin INTO fecha_fin_periodo
  FROM facturacion_recurrente
  WHERE id = facturacion_recurrente_uuid;

  IF fecha_fin_periodo > (SELECT fecha_fin FROM facturacion_recurrente WHERE id = facturacion_recurrente_uuid) THEN
    fecha_fin_periodo := (SELECT fecha_fin FROM facturacion_recurrente WHERE id = facturacion_recurrente_uuid);
  END IF;

  -- Calcular días del periodo
  dias_periodo := fecha_fin_periodo - fecha_inicio_periodo + 1;

  -- Calcular subtotal (prorratear el total del pedido)
  SELECT 
    (p.subtotal / GREATEST(1, p.fecha_fin - p.fecha_inicio + 1)) * dias_periodo
  INTO subtotal_calculado
  FROM pedidos p
  WHERE p.id = pedido_uuid;

  -- Calcular IVA y total
  iva_calculado := subtotal_calculado * 0.21;
  total_calculado := subtotal_calculado + iva_calculado;

  -- Crear registro de factura recurrente
  INSERT INTO facturas_recurrentes (
    facturacion_recurrente_id,
    pedido_id,
    periodo_inicio,
    periodo_fin,
    estado,
    subtotal,
    iva,
    total
  ) VALUES (
    facturacion_recurrente_uuid,
    pedido_uuid,
    fecha_inicio_periodo,
    fecha_fin_periodo,
    'pendiente',
    subtotal_calculado,
    iva_calculado,
    total_calculado
  ) RETURNING id INTO factura_recurrente_id;

  -- Calcular próxima fecha de facturación
  IF frecuencia_config = 'mensual' THEN
    fecha_proxima := fecha_fin_periodo + INTERVAL '1 day';
  ELSIF frecuencia_config = 'quincenal' THEN
    fecha_proxima := fecha_fin_periodo + INTERVAL '1 day';
  ELSIF frecuencia_config = 'semanal' THEN
    fecha_proxima := fecha_fin_periodo + INTERVAL '1 day';
  END IF;

  -- Actualizar facturación recurrente
  UPDATE facturacion_recurrente
  SET 
    fecha_ultima_factura = fecha_inicio_periodo,
    fecha_proxima_factura = fecha_proxima,
    cantidad_facturas_generadas = cantidad_facturas_generadas + 1,
    updated_at = NOW()
  WHERE id = facturacion_recurrente_uuid;

  -- Si la próxima factura excede la fecha fin, desactivar
  IF fecha_proxima > (SELECT fecha_fin FROM facturacion_recurrente WHERE id = facturacion_recurrente_uuid) THEN
    UPDATE facturacion_recurrente
    SET activa = false
    WHERE id = facturacion_recurrente_uuid;
  END IF;

  RETURN factura_recurrente_id;
END;
$$ LANGUAGE plpgsql;

-- Función para procesar todas las facturas recurrentes pendientes
CREATE OR REPLACE FUNCTION procesar_facturas_recurrentes_pendientes()
RETURNS TABLE(procesadas INTEGER, errores INTEGER) AS $$
DECLARE
  contador_ok INTEGER := 0;
  contador_error INTEGER := 0;
  facturacion_record RECORD;
BEGIN
  -- Buscar facturas recurrentes que deban procesarse hoy
  FOR facturacion_record IN
    SELECT id, pedido_id
    FROM facturacion_recurrente
    WHERE activa = true 
      AND fecha_proxima_factura <= CURRENT_DATE
  LOOP
    BEGIN
      -- Intentar generar la factura
      PERFORM generar_factura_periodo(facturacion_record.id);
      contador_ok := contador_ok + 1;
    EXCEPTION WHEN OTHERS THEN
      contador_error := contador_error + 1;
      
      -- Registrar el error
      INSERT INTO facturas_recurrentes (
        facturacion_recurrente_id,
        pedido_id,
        periodo_inicio,
        periodo_fin,
        estado,
        error_mensaje
      ) VALUES (
        facturacion_record.id,
        facturacion_record.pedido_id,
        CURRENT_DATE,
        CURRENT_DATE,
        'error',
        SQLERRM
      );
    END;
  END LOOP;

  RETURN QUERY SELECT contador_ok, contador_error;
END;
$$ LANGUAGE plpgsql;

-- Mensaje de confirmación
SELECT 'Sistema de facturación recurrente creado correctamente' as mensaje;

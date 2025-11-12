-- ================================================
-- SISTEMA DE FACTURACIÓN RECURRENTE
-- ================================================
-- Permite generar facturas automáticas para pedidos de larga duración (>30 días)
-- con facturación mensual, quincenal o semanal

-- ================================================
-- PASO 0: LIMPIAR FUNCIONES EXISTENTES (si las hay)
-- ================================================

DROP FUNCTION IF EXISTS procesar_facturas_recurrentes_pendientes() CASCADE;
DROP FUNCTION IF EXISTS generar_factura_periodo(UUID) CASCADE;
DROP FUNCTION IF EXISTS calcular_monto_prorrateado(UUID, DATE, DATE) CASCADE;
DROP FUNCTION IF EXISTS activar_facturacion_recurrente(UUID, TEXT, INTEGER, TEXT) CASCADE;

-- ================================================
-- PASO 1: TABLA DE CONFIGURACIÓN DE FACTURACIÓN RECURRENTE
-- ================================================

CREATE TABLE IF NOT EXISTS facturacion_recurrente (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('mensual', 'quincenal', 'semanal')),
  dia_facturacion INTEGER NOT NULL CHECK (dia_facturacion BETWEEN 1 AND 28),
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  fecha_proxima_factura DATE,
  fecha_ultima_factura DATE,
  activa BOOLEAN DEFAULT true,
  cantidad_facturas_generadas INTEGER DEFAULT 0,
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pedido_id)
);

-- Índices para mejorar performance
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_pedido ON facturacion_recurrente(pedido_id);
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_proxima_fecha ON facturacion_recurrente(fecha_proxima_factura) WHERE activa = true;

-- ================================================
-- PASO 2: TABLA DE FACTURAS RECURRENTES GENERADAS
-- ================================================

CREATE TABLE IF NOT EXISTS facturas_recurrentes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facturacion_recurrente_id UUID NOT NULL REFERENCES facturacion_recurrente(id) ON DELETE CASCADE,
  pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  numero_factura TEXT,
  periodo_inicio DATE NOT NULL,
  periodo_fin DATE NOT NULL,
  subtotal DECIMAL(10, 2) DEFAULT 0,
  iva DECIMAL(10, 2) DEFAULT 0,
  total DECIMAL(10, 2) DEFAULT 0,
  estado TEXT DEFAULT 'generada' CHECK (estado IN ('generada', 'enviada', 'pagada', 'cancelada')),
  fecha_generacion TIMESTAMPTZ DEFAULT NOW(),
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_facturacion ON facturas_recurrentes(facturacion_recurrente_id);
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_pedido ON facturas_recurrentes(pedido_id);
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_estado ON facturas_recurrentes(estado);

-- ================================================
-- PASO 3: FUNCIÓN PARA ACTIVAR FACTURACIÓN RECURRENTE
-- ================================================

CREATE OR REPLACE FUNCTION activar_facturacion_recurrente(
  p_pedido_id UUID,
  p_frecuencia TEXT,
  p_dia_facturacion INTEGER,
  p_notas TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_pedido RECORD;
  v_dias_duracion INTEGER;
  v_fecha_proxima DATE;
  v_facturacion_id UUID;
BEGIN
  -- Obtener datos del pedido
  SELECT * INTO v_pedido
  FROM pedidos
  WHERE id = p_pedido_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado: %', p_pedido_id;
  END IF;

  -- Calcular duración del pedido
  v_dias_duracion := v_pedido.fecha_fin - v_pedido.fecha_inicio;

  -- Verificar que el pedido sea de más de 30 días
  IF v_dias_duracion <= 30 THEN
    RAISE EXCEPTION 'La facturación recurrente solo está disponible para pedidos de más de 30 días. Este pedido es de % días.', v_dias_duracion;
  END IF;

  -- Calcular fecha de próxima factura
  v_fecha_proxima := DATE_TRUNC('month', v_pedido.fecha_inicio)::DATE + (p_dia_facturacion - 1);
  
  -- Si la fecha calculada es anterior a la fecha de inicio, mover al siguiente mes
  IF v_fecha_proxima < v_pedido.fecha_inicio THEN
    v_fecha_proxima := v_fecha_proxima + INTERVAL '1 month';
  END IF;

  -- Insertar o actualizar configuración
  INSERT INTO facturacion_recurrente (
    pedido_id,
    frecuencia,
    dia_facturacion,
    fecha_inicio,
    fecha_fin,
    fecha_proxima_factura,
    activa,
    notas
  ) VALUES (
    p_pedido_id,
    p_frecuencia,
    p_dia_facturacion,
    v_pedido.fecha_inicio,
    v_pedido.fecha_fin,
    v_fecha_proxima,
    true,
    p_notas
  )
  ON CONFLICT (pedido_id) DO UPDATE SET
    frecuencia = EXCLUDED.frecuencia,
    dia_facturacion = EXCLUDED.dia_facturacion,
    fecha_proxima_factura = EXCLUDED.fecha_proxima_factura,
    activa = true,
    notas = EXCLUDED.notas,
    updated_at = NOW()
  RETURNING id INTO v_facturacion_id;

  RETURN v_facturacion_id;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 4: FUNCIÓN PARA CALCULAR MONTO PRORRATEADO
-- ================================================

CREATE OR REPLACE FUNCTION calcular_monto_prorrateado(
  p_pedido_id UUID,
  p_fecha_inicio DATE,
  p_fecha_fin DATE
)
RETURNS TABLE(
  subtotal DECIMAL(10, 2),
  iva DECIMAL(10, 2),
  total DECIMAL(10, 2)
) AS $$
DECLARE
  v_pedido RECORD;
  v_dias_totales INTEGER;
  v_dias_periodo INTEGER;
  v_proporcion DECIMAL(10, 4);
  v_subtotal DECIMAL(10, 2);
  v_iva DECIMAL(10, 2);
  v_total DECIMAL(10, 2);
BEGIN
  -- Obtener datos del pedido
  SELECT * INTO v_pedido
  FROM pedidos
  WHERE id = p_pedido_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado: %', p_pedido_id;
  END IF;

  -- Calcular días totales del pedido
  v_dias_totales := v_pedido.fecha_fin - v_pedido.fecha_inicio;
  
  -- Calcular días del período
  v_dias_periodo := p_fecha_fin - p_fecha_inicio;
  
  -- Calcular proporción
  v_proporcion := v_dias_periodo::DECIMAL / v_dias_totales::DECIMAL;
  
  -- Calcular montos (el total del pedido ya incluye IVA)
  v_total := ROUND(v_pedido.total * v_proporcion, 2);
  v_subtotal := ROUND(v_total / 1.21, 2);
  v_iva := v_total - v_subtotal;

  RETURN QUERY SELECT v_subtotal, v_iva, v_total;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 5: FUNCIÓN PARA GENERAR FACTURA DE PERÍODO
-- ================================================

CREATE OR REPLACE FUNCTION generar_factura_periodo(
  p_facturacion_recurrente_id UUID
)
RETURNS UUID AS $$
DECLARE
  v_config RECORD;
  v_periodo_inicio DATE;
  v_periodo_fin DATE;
  v_montos RECORD;
  v_factura_id UUID;
  v_numero_factura TEXT;
  v_siguiente_fecha DATE;
BEGIN
  -- Obtener configuración
  SELECT * INTO v_config
  FROM facturacion_recurrente
  WHERE id = p_facturacion_recurrente_id
    AND activa = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Configuración de facturación recurrente no encontrada o inactiva: %', p_facturacion_recurrente_id;
  END IF;

  -- Determinar período
  v_periodo_inicio := COALESCE(v_config.fecha_ultima_factura, v_config.fecha_inicio);
  
  -- Calcular fin del período según frecuencia
  CASE v_config.frecuencia
    WHEN 'mensual' THEN
      v_periodo_fin := v_periodo_inicio + INTERVAL '1 month';
    WHEN 'quincenal' THEN
      v_periodo_fin := v_periodo_inicio + INTERVAL '15 days';
    WHEN 'semanal' THEN
      v_periodo_fin := v_periodo_inicio + INTERVAL '7 days';
  END CASE;

  -- No exceder la fecha fin del pedido
  IF v_periodo_fin > v_config.fecha_fin THEN
    v_periodo_fin := v_config.fecha_fin;
  END IF;

  -- Calcular montos prorrateados
  SELECT * INTO v_montos
  FROM calcular_monto_prorrateado(v_config.pedido_id, v_periodo_inicio, v_periodo_fin);

  -- Generar número de factura
  v_numero_factura := 'FREC-' || TO_CHAR(NOW(), 'YYYY') || '-' || 
    LPAD((v_config.cantidad_facturas_generadas + 1)::TEXT, 6, '0');

  -- Crear factura
  INSERT INTO facturas_recurrentes (
    facturacion_recurrente_id,
    pedido_id,
    numero_factura,
    periodo_inicio,
    periodo_fin,
    subtotal,
    iva,
    total,
    estado,
    notas
  ) VALUES (
    p_facturacion_recurrente_id,
    v_config.pedido_id,
    v_numero_factura,
    v_periodo_inicio,
    v_periodo_fin,
    v_montos.subtotal,
    v_montos.iva,
    v_montos.total,
    'generada',
    'Factura generada automáticamente para período ' || v_periodo_inicio || ' - ' || v_periodo_fin
  ) RETURNING id INTO v_factura_id;

  -- Calcular siguiente fecha de facturación
  CASE v_config.frecuencia
    WHEN 'mensual' THEN
      v_siguiente_fecha := v_periodo_fin + INTERVAL '1 month';
    WHEN 'quincenal' THEN
      v_siguiente_fecha := v_periodo_fin + INTERVAL '15 days';
    WHEN 'semanal' THEN
      v_siguiente_fecha := v_periodo_fin + INTERVAL '7 days';
  END CASE;

  -- Actualizar configuración
  UPDATE facturacion_recurrente
  SET 
    fecha_ultima_factura = v_periodo_fin,
    fecha_proxima_factura = CASE 
      WHEN v_siguiente_fecha <= fecha_fin THEN v_siguiente_fecha
      ELSE NULL
    END,
    cantidad_facturas_generadas = cantidad_facturas_generadas + 1,
    activa = CASE 
      WHEN v_siguiente_fecha > fecha_fin THEN false
      ELSE activa
    END,
    updated_at = NOW()
  WHERE id = p_facturacion_recurrente_id;

  RETURN v_factura_id;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 6: FUNCIÓN PARA PROCESAR FACTURAS PENDIENTES (CRON)
-- ================================================

CREATE OR REPLACE FUNCTION procesar_facturas_recurrentes_pendientes()
RETURNS TABLE(
  facturacion_id UUID,
  factura_generada_id UUID,
  pedido_id UUID,
  mensaje TEXT
) AS $$
DECLARE
  v_config RECORD;
  v_factura_id UUID;
BEGIN
  -- Buscar configuraciones activas con fecha de facturación vencida
  FOR v_config IN
    SELECT *
    FROM facturacion_recurrente
    WHERE activa = true
      AND fecha_proxima_factura IS NOT NULL
      AND fecha_proxima_factura <= CURRENT_DATE
  LOOP
    BEGIN
      -- Generar factura
      v_factura_id := generar_factura_periodo(v_config.id);
      
      -- Retornar resultado
      RETURN QUERY SELECT 
        v_config.id,
        v_factura_id,
        v_config.pedido_id,
        'Factura generada exitosamente'::TEXT;
    EXCEPTION WHEN OTHERS THEN
      -- Registrar error pero continuar con las demás
      RETURN QUERY SELECT 
        v_config.id,
        NULL::UUID,
        v_config.pedido_id,
        ('ERROR: ' || SQLERRM)::TEXT;
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ================================================
-- PASO 7: TRIGGERS PARA ACTUALIZAR TIMESTAMPS
-- ================================================

CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER facturacion_recurrente_updated
  BEFORE UPDATE ON facturacion_recurrente
  FOR EACH ROW
  EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER facturas_recurrentes_updated
  BEFORE UPDATE ON facturas_recurrentes
  FOR EACH ROW
  EXECUTE FUNCTION update_timestamp();

-- ================================================
-- MENSAJES DE CONFIRMACIÓN
-- ================================================

SELECT 
  '✅ Sistema de facturación recurrente instalado correctamente' as mensaje,
  'Tabla facturacion_recurrente creada' as tabla_1,
  'Tabla facturas_recurrentes creada' as tabla_2,
  'Función activar_facturacion_recurrente() creada' as funcion_1,
  'Función calcular_monto_prorrateado() creada' as funcion_2,
  'Función generar_factura_periodo() creada' as funcion_3,
  'Función procesar_facturas_recurrentes_pendientes() creada' as funcion_4,
  'Para pedidos >30 días se puede activar facturación automática mensual/quincenal/semanal' as info;
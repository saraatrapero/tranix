-- ================================================
-- 49 - IMPLEMENTAR FUNCIONES FACTURACIÓN RECURRENTE
-- ================================================
-- Implementa las funciones SQL necesarias para facturación recurrente
-- que incluyan correctamente los extras en el cálculo de totales

-- Crear tabla facturacion_recurrente si no existe
CREATE TABLE IF NOT EXISTS facturacion_recurrente (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  activa BOOLEAN DEFAULT true,
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('mensual', 'quincenal', 'semanal')),
  dia_facturacion INTEGER NOT NULL CHECK (dia_facturacion BETWEEN 1 AND 31),
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  fecha_proxima_factura DATE,
  fecha_ultima_factura DATE,
  cantidad_facturas_generadas INTEGER DEFAULT 0,
  notas TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Crear tabla facturas_recurrentes (registro de facturas generadas)
CREATE TABLE IF NOT EXISTS facturas_recurrentes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facturacion_recurrente_id UUID NOT NULL REFERENCES facturacion_recurrente(id) ON DELETE CASCADE,
  factura_id UUID REFERENCES facturas(id),
  pedido_id UUID NOT NULL REFERENCES pedidos(id),
  periodo_inicio DATE NOT NULL,
  periodo_fin DATE NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'generada', 'error')),
  fecha_generacion TIMESTAMP WITH TIME ZONE,
  subtotal DECIMAL(10,2) DEFAULT 0,
  iva DECIMAL(10,2) DEFAULT 0,
  total DECIMAL(10,2) DEFAULT 0,
  error_mensaje TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_pedido ON facturacion_recurrente(pedido_id);
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_activa ON facturacion_recurrente(activa);
CREATE INDEX IF NOT EXISTS idx_facturacion_recurrente_proxima ON facturacion_recurrente(fecha_proxima_factura);
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_facturacion ON facturas_recurrentes(facturacion_recurrente_id);
CREATE INDEX IF NOT EXISTS idx_facturas_recurrentes_estado ON facturas_recurrentes(estado);

-- Función para verificar si un pedido requiere facturación recurrente
CREATE OR REPLACE FUNCTION pedido_requiere_facturacion_recurrente(pedido_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
  dias_duracion INTEGER;
BEGIN
  -- Calcular duración del pedido en días
  SELECT EXTRACT(DAY FROM (fecha_fin - fecha_inicio))
  INTO dias_duracion
  FROM pedidos
  WHERE id = pedido_uuid;

  -- Requiere facturación recurrente si dura más de 30 días
  RETURN COALESCE(dias_duracion, 0) > 30;
END;
$$ LANGUAGE plpgsql;

-- Función para activar facturación recurrente
CREATE OR REPLACE FUNCTION activar_facturacion_recurrente(
  p_pedido_id UUID,
  p_frecuencia TEXT,
  p_dia_facturacion INTEGER,
  p_notas TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_facturacion_id UUID;
  v_fecha_inicio DATE;
  v_fecha_fin DATE;
  v_proxima_factura DATE;
BEGIN
  -- Obtener fechas del pedido
  SELECT fecha_inicio, fecha_fin
  INTO v_fecha_inicio, v_fecha_fin
  FROM pedidos
  WHERE id = p_pedido_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado';
  END IF;

  -- Calcular próxima fecha de facturación
  v_proxima_factura := CASE
    WHEN p_frecuencia = 'mensual' THEN
      DATE_TRUNC('month', v_fecha_inicio) + INTERVAL '1 month' - INTERVAL '1 day' + (p_dia_facturacion - 1 || ' days')::INTERVAL
    WHEN p_frecuencia = 'quincenal' THEN
      v_fecha_inicio + INTERVAL '14 days'
    WHEN p_frecuencia = 'semanal' THEN
      v_fecha_inicio + INTERVAL '7 days'
    ELSE
      v_fecha_inicio + INTERVAL '1 month'
  END;

  -- Asegurar que la próxima factura no sea anterior a hoy
  IF v_proxima_factura < CURRENT_DATE THEN
    v_proxima_factura := CASE
      WHEN p_frecuencia = 'mensual' THEN
        DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month' - INTERVAL '1 day' + (p_dia_facturacion - 1 || ' days')::INTERVAL
      WHEN p_frecuencia = 'quincenal' THEN
        CURRENT_DATE + INTERVAL '14 days'
      WHEN p_frecuencia = 'semanal' THEN
        CURRENT_DATE + INTERVAL '7 days'
      ELSE
        CURRENT_DATE + INTERVAL '1 month'
    END;
  END IF;

  -- Insertar configuración de facturación recurrente
  INSERT INTO facturacion_recurrente (
    pedido_id, frecuencia, dia_facturacion, fecha_inicio, fecha_fin,
    fecha_proxima_factura, notas
  )
  VALUES (
    p_pedido_id, p_frecuencia, p_dia_facturacion, v_fecha_inicio, v_fecha_fin,
    v_proxima_factura, p_notas
  )
  RETURNING id INTO v_facturacion_id;

  RETURN v_facturacion_id;
END;
$$ LANGUAGE plpgsql;

-- Función para calcular el total prorrateado de un período (INCLUYENDO EXTRAS)
CREATE OR REPLACE FUNCTION calcular_total_periodo_facturacion(
  p_pedido_id UUID,
  p_periodo_inicio DATE,
  p_periodo_fin DATE
)
RETURNS TABLE(subtotal DECIMAL, iva DECIMAL, total DECIMAL) AS $$
DECLARE
  v_total_pedido DECIMAL := 0;
  v_dias_totales INTEGER;
  v_dias_periodo INTEGER;
  v_subtotal_periodo DECIMAL;
  v_iva_periodo DECIMAL;
  v_total_periodo DECIMAL;
BEGIN
  -- Obtener el total actual del pedido (que incluye items + extras + IVA)
  SELECT COALESCE(p.total, 0)
  INTO v_total_pedido
  FROM pedidos p
  WHERE p.id = p_pedido_id;

  IF v_total_pedido = 0 THEN
    -- Si no hay total calculado, calcularlo manualmente
    SELECT COALESCE(p.subtotal, 0) + COALESCE(p.iva, 0)
    INTO v_total_pedido
    FROM pedidos p
    WHERE p.id = p_pedido_id;
  END IF;

  -- Calcular días totales del pedido
  SELECT EXTRACT(DAY FROM (fecha_fin - fecha_inicio))
  INTO v_dias_totales
  FROM pedidos
  WHERE id = p_pedido_id;

  -- Calcular días del período actual
  v_dias_periodo := EXTRACT(DAY FROM (p_periodo_fin - p_periodo_inicio)) + 1;

  -- Evitar división por cero
  IF v_dias_totales = 0 OR v_dias_totales IS NULL THEN
    v_dias_totales := 1;
  END IF;

  -- Calcular subtotal prorrateado (sin IVA)
  -- El total del pedido incluye IVA, así que necesitamos calcular el subtotal base
  v_subtotal_periodo := (v_total_pedido / 1.21) * (v_dias_periodo::DECIMAL / v_dias_totales::DECIMAL);

  -- Calcular IVA del período
  v_iva_periodo := v_subtotal_periodo * 0.21;

  -- Total del período
  v_total_periodo := v_subtotal_periodo + v_iva_periodo;

  RETURN QUERY SELECT v_subtotal_periodo, v_iva_periodo, v_total_periodo;
END;
$$ LANGUAGE plpgsql;

-- Función para generar factura de un período específico
CREATE OR REPLACE FUNCTION generar_factura_periodo(p_facturacion_recurrente_uuid UUID)
RETURNS UUID AS $$
DECLARE
  v_factura_recurrente_id UUID;
  v_configuracion RECORD;
  v_periodo_inicio DATE;
  v_periodo_fin DATE;
  v_subtotal DECIMAL;
  v_iva DECIMAL;
  v_total DECIMAL;
BEGIN
  -- Obtener configuración de facturación recurrente
  SELECT * INTO v_configuracion
  FROM facturacion_recurrente
  WHERE id = p_facturacion_recurrente_uuid AND activa = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Configuración de facturación recurrente no encontrada o inactiva';
  END IF;

  -- Determinar período actual basado en frecuencia
  CASE v_configuracion.frecuencia
    WHEN 'mensual' THEN
      -- Mes actual
      v_periodo_inicio := DATE_TRUNC('month', CURRENT_DATE);
      v_periodo_fin := (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE;
    WHEN 'quincenal' THEN
      -- Período de 15 días
      IF EXTRACT(DAY FROM CURRENT_DATE) <= 15 THEN
        v_periodo_inicio := DATE_TRUNC('month', CURRENT_DATE);
        v_periodo_fin := DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '14 days';
      ELSE
        v_periodo_inicio := DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '15 days';
        v_periodo_fin := (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE;
      END IF;
    WHEN 'semanal' THEN
      -- Semana actual
      v_periodo_inicio := DATE_TRUNC('week', CURRENT_DATE);
      v_periodo_fin := (DATE_TRUNC('week', CURRENT_DATE) + INTERVAL '6 days')::DATE;
    ELSE
      RAISE EXCEPTION 'Frecuencia no soportada: %', v_configuracion.frecuencia;
  END;

  -- Verificar que no exista ya una factura para este período
  IF EXISTS (
    SELECT 1 FROM facturas_recurrentes
    WHERE facturacion_recurrente_id = p_facturacion_recurrente_uuid
      AND periodo_inicio = v_periodo_inicio
      AND periodo_fin = v_periodo_fin
      AND estado IN ('generada', 'pendiente')
  ) THEN
    RAISE EXCEPTION 'Ya existe una factura para el período % - %', v_periodo_inicio, v_periodo_fin;
  END IF;

  -- Calcular totales del período (INCLUYENDO EXTRAS)
  SELECT * INTO v_subtotal, v_iva, v_total
  FROM calcular_total_periodo_facturacion(v_configuracion.pedido_id, v_periodo_inicio, v_periodo_fin);

  -- Insertar registro de factura recurrente
  INSERT INTO facturas_recurrentes (
    facturacion_recurrente_id,
    pedido_id,
    periodo_inicio,
    periodo_fin,
    estado,
    fecha_generacion,
    subtotal,
    iva,
    total
  )
  VALUES (
    p_facturacion_recurrente_uuid,
    v_configuracion.pedido_id,
    v_periodo_inicio,
    v_periodo_fin,
    'generada',
    now(),
    v_subtotal,
    v_iva,
    v_total
  )
  RETURNING id INTO v_factura_recurrente_id;

  -- Actualizar configuración: próxima factura y contador
  UPDATE facturacion_recurrente
  SET
    fecha_ultima_factura = CURRENT_DATE,
    fecha_proxima_factura = CASE
      WHEN frecuencia = 'mensual' THEN
        fecha_proxima_factura + INTERVAL '1 month'
      WHEN frecuencia = 'quincenal' THEN
        fecha_proxima_factura + INTERVAL '15 days'
      WHEN frecuencia = 'semanal' THEN
        fecha_proxima_factura + INTERVAL '7 days'
      ELSE
        fecha_proxima_factura + INTERVAL '1 month'
    END,
    cantidad_facturas_generadas = cantidad_facturas_generadas + 1,
    updated_at = now()
  WHERE id = p_facturacion_recurrente_uuid;

  RETURN v_factura_recurrente_id;
END;
$$ LANGUAGE plpgsql;

-- Función para procesar todas las facturas recurrentes pendientes
CREATE OR REPLACE FUNCTION procesar_facturas_recurrentes_pendientes()
RETURNS TABLE(procesadas INTEGER, errores INTEGER) AS $$
DECLARE
  v_configuracion RECORD;
  v_procesadas INTEGER := 0;
  v_errores INTEGER := 0;
  v_factura_id UUID;
BEGIN
  -- Procesar cada configuración activa que tenga facturas pendientes
  FOR v_configuracion IN
    SELECT * FROM facturacion_recurrente
    WHERE activa = true
      AND fecha_proxima_factura <= CURRENT_DATE
  LOOP
    BEGIN
      -- Intentar generar factura del período
      SELECT generar_factura_periodo(v_configuracion.id) INTO v_factura_id;
      v_procesadas := v_procesadas + 1;

    EXCEPTION WHEN OTHERS THEN
      -- Registrar error
      INSERT INTO facturas_recurrentes (
        facturacion_recurrente_id,
        pedido_id,
        periodo_inicio,
        periodo_fin,
        estado,
        error_mensaje
      )
      VALUES (
        v_configuracion.id,
        v_configuracion.pedido_id,
        CURRENT_DATE,
        CURRENT_DATE,
        'error',
        SQLERRM
      );

      v_errores := v_errores + 1;
    END;
  END LOOP;

  RETURN QUERY SELECT v_procesadas, v_errores;
END;
$$ LANGUAGE plpgsql;

-- Comentarios explicativos
COMMENT ON TABLE facturacion_recurrente IS 'Configuración de facturación recurrente para pedidos largos';
COMMENT ON TABLE facturas_recurrentes IS 'Registro de facturas generadas por facturación recurrente';
COMMENT ON FUNCTION pedido_requiere_facturacion_recurrente(UUID) IS 'Verifica si un pedido requiere facturación recurrente (>30 días)';
COMMENT ON FUNCTION activar_facturacion_recurrente(UUID, TEXT, INTEGER, TEXT) IS 'Activa facturación recurrente para un pedido';
COMMENT ON FUNCTION calcular_total_periodo_facturacion(UUID, DATE, DATE) IS 'Calcula el total prorrateado de un período incluyendo items + extras + IVA';
COMMENT ON FUNCTION generar_factura_periodo(UUID) IS 'Genera una factura para el período actual de una configuración recurrente';
COMMENT ON FUNCTION procesar_facturas_recurrentes_pendientes() IS 'Procesa todas las facturas recurrentes pendientes';

-- Función para corregir facturas recurrentes existentes que no incluyeron extras
CREATE OR REPLACE FUNCTION corregir_facturas_recurrentes_sin_extras()
RETURNS INTEGER AS $$
DECLARE
  v_factura RECORD;
  v_subtotal DECIMAL;
  v_iva DECIMAL;
  v_total DECIMAL;
  v_corregidas INTEGER := 0;
BEGIN
  -- Para cada factura recurrente pendiente o generada
  FOR v_factura IN
    SELECT fr.*, frp.pedido_id
    FROM facturas_recurrentes fr
    JOIN facturacion_recurrente frp ON fr.facturacion_recurrente_id = frp.id
    WHERE fr.estado IN ('pendiente', 'generada')
  LOOP
    -- Recalcular totales incluyendo extras
    SELECT * INTO v_subtotal, v_iva, v_total
    FROM calcular_total_periodo_facturacion(
      v_factura.pedido_id,
      v_factura.periodo_inicio,
      v_factura.periodo_fin
    );

    -- Actualizar si los totales son diferentes
    IF v_total != COALESCE(v_factura.total, 0) THEN
      UPDATE facturas_recurrentes
      SET
        subtotal = v_subtotal,
        iva = v_iva,
        total = v_total,
        updated_at = now()
      WHERE id = v_factura.id;

      v_corregidas := v_corregidas + 1;
    END IF;
  END LOOP;

  RETURN v_corregidas;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION corregir_facturas_recurrentes_sin_extras() IS 'Corrige facturas recurrentes existentes que no incluyeron extras en el cálculo';

-- Mensaje de confirmación
SELECT
  '49 - Funciones de facturación recurrente implementadas correctamente' AS mensaje,
  (SELECT COUNT(*) FROM facturacion_recurrente) AS configuraciones_activas,
  (SELECT COUNT(*) FROM facturas_recurrentes) AS facturas_generadas;</content>
<parameter name="filePath">vscode-vfs://github/saraatrapero/tranix/scripts/49-implementar-funciones-facturacion-recurrente.sql
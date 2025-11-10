-- ================================================
-- SISTEMA DE EXTRAS PARA RESERVAS Y PEDIDOS
-- ================================================
-- Este script crea tablas para gestionar extras/servicios adicionales
-- como transporte de entrega/recogida y mantenimientos

-- 1. TABLA DE TIPOS DE EXTRAS (Catálogo de servicios adicionales disponibles)
CREATE TABLE IF NOT EXISTS tipos_extras (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL,
  descripcion TEXT,
  tipo_calculo VARCHAR(50) NOT NULL DEFAULT 'fijo', -- 'fijo', 'por_dia', 'por_articulo'
  precio_base DECIMAL(10,2) NOT NULL DEFAULT 0,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. TABLA DE EXTRAS DE PEDIDOS (Instancias de servicios aplicados a pedidos)
CREATE TABLE IF NOT EXISTS extras_pedido (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  tipo_extra_id UUID REFERENCES tipos_extras(id),
  nombre VARCHAR(200) NOT NULL, -- Permite personalizar el nombre
  descripcion TEXT,
  tipo_calculo VARCHAR(50) NOT NULL DEFAULT 'fijo', -- 'fijo', 'por_dia', 'por_articulo'
  precio_unitario DECIMAL(10,2) NOT NULL,
  cantidad INTEGER DEFAULT 1, -- Días de mantenimiento, número de entregas, etc.
  subtotal DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. TABLA DE EXTRAS DE RESERVAS (Instancias de servicios aplicados a reservas)
CREATE TABLE IF NOT EXISTS extras_reserva (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  reserva_id UUID NOT NULL REFERENCES reservas(id) ON DELETE CASCADE,
  tipo_extra_id UUID REFERENCES tipos_extras(id),
  nombre VARCHAR(200) NOT NULL,
  descripcion TEXT,
  tipo_calculo VARCHAR(50) NOT NULL DEFAULT 'fijo',
  precio_unitario DECIMAL(10,2) NOT NULL,
  cantidad INTEGER DEFAULT 1,
  subtotal DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para mejorar rendimiento
CREATE INDEX IF NOT EXISTS idx_extras_pedido_pedido ON extras_pedido(pedido_id);
CREATE INDEX IF NOT EXISTS idx_extras_pedido_tipo ON extras_pedido(tipo_extra_id);
CREATE INDEX IF NOT EXISTS idx_extras_reserva_reserva ON extras_reserva(reserva_id);
CREATE INDEX IF NOT EXISTS idx_extras_reserva_tipo ON extras_reserva(tipo_extra_id);

-- Insertar tipos de extras predefinidos
INSERT INTO tipos_extras (nombre, descripcion, tipo_calculo, precio_base, activo)
VALUES
  ('Transporte - Entrega', 'Servicio de entrega en el domicilio del cliente', 'fijo', 50.00, true),
  ('Transporte - Recogida', 'Servicio de recogida en el domicilio del cliente', 'fijo', 50.00, true),
  ('Mantenimiento diario', 'Servicio de mantenimiento y revisión de equipos', 'por_dia', 30.00, true),
  ('Montaje de estructuras', 'Montaje profesional de estructuras y mobiliario', 'fijo', 150.00, true),
  ('Desmontaje de estructuras', 'Desmontaje y recogida de estructuras y mobiliario', 'fijo', 100.00, true),
  ('Limpieza post-evento', 'Servicio de limpieza después del evento', 'fijo', 80.00, true)
ON CONFLICT DO NOTHING;

-- Función para recalcular totales de pedido incluyendo extras
CREATE OR REPLACE FUNCTION recalcular_total_pedido_con_extras(pedido_uuid UUID)
RETURNS void AS $$
DECLARE
  subtotal_items DECIMAL(10,2);
  subtotal_extras DECIMAL(10,2);
  subtotal_total DECIMAL(10,2);
  iva_calculado DECIMAL(10,2);
  total_calculado DECIMAL(10,2);
BEGIN
  -- Calcular subtotal de items
  SELECT COALESCE(SUM(subtotal), 0) INTO subtotal_items
  FROM items_pedido
  WHERE pedido_id = pedido_uuid;

  -- Calcular subtotal de extras
  SELECT COALESCE(SUM(subtotal), 0) INTO subtotal_extras
  FROM extras_pedido
  WHERE pedido_id = pedido_uuid;

  -- Subtotal total
  subtotal_total := subtotal_items + subtotal_extras;

  -- Calcular IVA (21%)
  iva_calculado := subtotal_total * 0.21;

  -- Calcular total
  total_calculado := subtotal_total + iva_calculado;

  -- Actualizar pedido
  UPDATE pedidos
  SET 
    subtotal = subtotal_total,
    iva = iva_calculado,
    total = total_calculado,
    updated_at = NOW()
  WHERE id = pedido_uuid;
END;
$$ LANGUAGE plpgsql;

-- Función para recalcular totales de reserva incluyendo extras
CREATE OR REPLACE FUNCTION recalcular_total_reserva_con_extras(reserva_uuid UUID)
RETURNS void AS $$
DECLARE
  subtotal_items DECIMAL(10,2);
  subtotal_extras DECIMAL(10,2);
  subtotal_total DECIMAL(10,2);
  iva_calculado DECIMAL(10,2);
  total_calculado DECIMAL(10,2);
BEGIN
  -- Calcular subtotal de items
  SELECT COALESCE(SUM(subtotal), 0) INTO subtotal_items
  FROM items_reserva
  WHERE reserva_id = reserva_uuid;

  -- Calcular subtotal de extras
  SELECT COALESCE(SUM(subtotal), 0) INTO subtotal_extras
  FROM extras_reserva
  WHERE reserva_id = reserva_uuid;

  -- Subtotal total
  subtotal_total := subtotal_items + subtotal_extras;

  -- Calcular IVA (21%)
  iva_calculado := subtotal_total * 0.21;

  -- Calcular total
  total_calculado := subtotal_total + iva_calculado;

  -- Actualizar reserva
  UPDATE reservas
  SET 
    subtotal = subtotal_total,
    iva = iva_calculado,
    total = total_calculado,
    updated_at = NOW()
  WHERE id = reserva_uuid;
END;
$$ LANGUAGE plpgsql;

-- Triggers para recalcular automáticamente cuando se modifican extras
CREATE OR REPLACE FUNCTION trigger_recalcular_pedido_extras()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recalcular_total_pedido_con_extras(OLD.pedido_id);
    RETURN OLD;
  ELSE
    PERFORM recalcular_total_pedido_con_extras(NEW.pedido_id);
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trigger_recalcular_reserva_extras()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recalcular_total_reserva_con_extras(OLD.reserva_id);
    RETURN OLD;
  ELSE
    PERFORM recalcular_total_reserva_con_extras(NEW.reserva_id);
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Crear triggers
DROP TRIGGER IF EXISTS trigger_extras_pedido_cambio ON extras_pedido;
CREATE TRIGGER trigger_extras_pedido_cambio
  AFTER INSERT OR UPDATE OR DELETE ON extras_pedido
  FOR EACH ROW EXECUTE FUNCTION trigger_recalcular_pedido_extras();

DROP TRIGGER IF EXISTS trigger_extras_reserva_cambio ON extras_reserva;
CREATE TRIGGER trigger_extras_reserva_cambio
  AFTER INSERT OR UPDATE OR DELETE ON extras_reserva
  FOR EACH ROW EXECUTE FUNCTION trigger_recalcular_reserva_extras();

-- Mensaje de confirmación
SELECT 'Sistema de extras creado correctamente' as mensaje;

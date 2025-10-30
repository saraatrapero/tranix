-- ============================================
-- SEPARACIÓN DE RESERVAS Y PEDIDOS
-- ============================================
-- 
-- CONCEPTOS:
-- - RESERVA: Solicitud provisional, no confirmada. Puede cancelarse sin compromiso.
-- - PEDIDO: Confirmación de una reserva. Compromiso real con el cliente.
-- 
-- FLUJO:
-- 1. Cliente crea RESERVA (estado: provisional)
-- 2. Reserva se puede convertir en PEDIDO (confirmado)
-- 3. También se puede crear PEDIDO directamente (sin reserva previa)
--
-- ============================================

-- Tabla de RESERVAS (provisional, no confirmadas)
CREATE TABLE IF NOT EXISTS reservas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_reserva VARCHAR(50) UNIQUE NOT NULL,
  
  -- Datos del cliente
  cliente_id UUID REFERENCES usuarios(id),
  cliente_nombre VARCHAR(200),
  cliente_email VARCHAR(255),
  cliente_telefono VARCHAR(20),
  cliente_empresa VARCHAR(200),
  cliente_nif VARCHAR(50),
  
  -- Fechas
  fecha_reserva TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  fecha_expiracion TIMESTAMP WITH TIME ZONE, -- Cuándo caduca la reserva si no se confirma
  
  -- Dirección de entrega/recogida
  calle TEXT,
  codigo_postal VARCHAR(20),
  ciudad VARCHAR(100),
  
  -- Estados posibles: 'provisional', 'expirada', 'cancelada', 'convertida_a_pedido'
  estado VARCHAR(50) DEFAULT 'provisional',
  
  -- Importes (provisionales, pueden cambiar al confirmar)
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  iva DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  
  -- Relación con pedido (si se convirtió)
  pedido_id UUID REFERENCES pedidos(id),
  
  notas TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de items de RESERVA
CREATE TABLE IF NOT EXISTS items_reserva (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  reserva_id UUID REFERENCES reservas(id) ON DELETE CASCADE,
  articulo_id UUID REFERENCES articulos(id),
  articulo_codigo VARCHAR(50),
  articulo_nombre VARCHAR(200),
  cantidad INTEGER NOT NULL DEFAULT 1,
  precio_unitario DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Modificar tabla PEDIDOS para añadir referencia a reserva origen (opcional)
ALTER TABLE pedidos 
ADD COLUMN IF NOT EXISTS reserva_origen_id UUID REFERENCES reservas(id);

ALTER TABLE pedidos
ADD COLUMN IF NOT EXISTS tipo_origen VARCHAR(50) DEFAULT 'directo'; -- 'directo' o 'desde_reserva'

-- Índices para mejorar rendimiento
CREATE INDEX IF NOT EXISTS idx_reservas_cliente ON reservas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_reservas_estado ON reservas(estado);
CREATE INDEX IF NOT EXISTS idx_reservas_fechas ON reservas(fecha_inicio, fecha_fin);
CREATE INDEX IF NOT EXISTS idx_reservas_numero ON reservas(numero_reserva);
CREATE INDEX IF NOT EXISTS idx_items_reserva ON items_reserva(reserva_id);
CREATE INDEX IF NOT EXISTS idx_items_reserva_articulo ON items_reserva(articulo_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_reserva_origen ON pedidos(reserva_origen_id);

-- Función para generar número de reserva único
CREATE OR REPLACE FUNCTION generar_numero_reserva()
RETURNS TEXT AS $$
DECLARE
  nuevo_numero TEXT;
  existe BOOLEAN;
BEGIN
  LOOP
    -- Formato: RES-YYYYMMDD-XXXX (Ej: RES-20251030-0001)
    nuevo_numero := 'RES-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || 
                    LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');
    
    -- Verificar si ya existe
    SELECT EXISTS(SELECT 1 FROM reservas WHERE numero_reserva = nuevo_numero) INTO existe;
    
    EXIT WHEN NOT existe;
  END LOOP;
  
  RETURN nuevo_numero;
END;
$$ LANGUAGE plpgsql;

-- Vista combinada de reservas y pedidos para reportes
CREATE OR REPLACE VIEW vista_reservas_pedidos AS
SELECT 
  'reserva' as tipo,
  r.id,
  r.numero_reserva as numero,
  r.cliente_nombre,
  r.cliente_email,
  r.fecha_inicio,
  r.fecha_fin,
  r.estado,
  r.total,
  r.created_at,
  r.pedido_id as pedido_relacionado
FROM reservas r
UNION ALL
SELECT 
  'pedido' as tipo,
  p.id,
  p.numero_pedido as numero,
  p.cliente_nombre,
  p.cliente_email,
  p.fecha_inicio,
  p.fecha_fin,
  p.estado,
  p.total,
  p.created_at,
  p.reserva_origen_id as pedido_relacionado
FROM pedidos p;

-- Políticas RLS para reservas (si las necesitas)
ALTER TABLE reservas ENABLE ROW LEVEL SECURITY;
ALTER TABLE items_reserva ENABLE ROW LEVEL SECURITY;

-- Eliminar políticas existentes si existen
DROP POLICY IF EXISTS "Usuarios pueden ver todas las reservas" ON reservas;
DROP POLICY IF EXISTS "Usuarios pueden crear reservas" ON reservas;
DROP POLICY IF EXISTS "Usuarios pueden actualizar reservas" ON reservas;
DROP POLICY IF EXISTS "Usuarios pueden ver items de reservas" ON items_reserva;
DROP POLICY IF EXISTS "Usuarios pueden crear items de reservas" ON items_reserva;

-- Permitir a todos los autenticados ver y crear reservas
-- NOTA: Como usas adminClient con service_role_key, estas políticas se bypassean automáticamente
CREATE POLICY "Usuarios pueden ver todas las reservas"
  ON reservas FOR SELECT
  USING (true); -- Permitir a todos

CREATE POLICY "Usuarios pueden crear reservas"
  ON reservas FOR INSERT
  WITH CHECK (true); -- Permitir a todos

CREATE POLICY "Usuarios pueden actualizar reservas"
  ON reservas FOR UPDATE
  USING (true); -- Permitir a todos

CREATE POLICY "Usuarios pueden ver items de reservas"
  ON items_reserva FOR SELECT
  USING (true); -- Permitir a todos

CREATE POLICY "Usuarios pueden crear items de reservas"
  ON items_reserva FOR INSERT
  WITH CHECK (true); -- Permitir a todos

-- Comentarios para documentación
COMMENT ON TABLE reservas IS 'Reservas provisionales de artículos, no confirmadas. Pueden convertirse en pedidos.';
COMMENT ON TABLE items_reserva IS 'Artículos incluidos en cada reserva.';
COMMENT ON COLUMN reservas.estado IS 'Estados: provisional, expirada, cancelada, convertida_a_pedido';
COMMENT ON COLUMN reservas.fecha_expiracion IS 'Fecha límite para confirmar la reserva';
COMMENT ON COLUMN pedidos.tipo_origen IS 'Indica si el pedido es directo o viene de una reserva';

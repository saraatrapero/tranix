-- ================================================
-- 00 - SETUP INICIAL OBLIGATORIO
-- ================================================
-- Crea las tablas básicas necesarias ANTES de cualquier otro script
-- Ejecutar ESTE script PRIMERO si tienes errores de "column does not exist"

-- Crear tabla categorias si no existe
CREATE TABLE IF NOT EXISTS categorias (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear tabla articulos si no existe
CREATE TABLE IF NOT EXISTS articulos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL,
  descripcion TEXT,
  subtitulo VARCHAR(300),
  imagen_url TEXT,
  categoria_id UUID REFERENCES categorias(id),
  cantidad_total INTEGER NOT NULL DEFAULT 1,
  precio_por_metro DECIMAL(10,2),
  precio_por_hora DECIMAL(10,2),
  precio_por_dia DECIMAL(10,2),
  precio_por_dia_calendario DECIMAL(10,2),
  precio_por_noche DECIMAL(10,2),
  tipo_precio VARCHAR(50) DEFAULT 'dia',
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear tabla usuarios si no existe
CREATE TABLE IF NOT EXISTS usuarios (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  apellido VARCHAR(100) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  telefono VARCHAR(20),
  empresa VARCHAR(200),
  id_fiscal VARCHAR(50),
  calle TEXT,
  ciudad VARCHAR(100),
  codigo_postal VARCHAR(20),
  pais VARCHAR(100) DEFAULT 'España',
  direccion_secundaria TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear tabla pedidos si no existe
CREATE TABLE IF NOT EXISTS pedidos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_pedido VARCHAR(50) UNIQUE NOT NULL,
  usuario_id UUID REFERENCES usuarios(id),
  estado VARCHAR(50) DEFAULT 'pendiente',
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  ubicacion_recogida VARCHAR(300),
  ubicacion_entrega VARCHAR(300),
  medio_transporte VARCHAR(100),
  horario_recogida TIME,
  horario_entrega TIME,
  km_transporte INTEGER,
  coste_transporte DECIMAL(10,2),
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  iva DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  notas TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear tabla items_pedido si no existe
CREATE TABLE IF NOT EXISTS items_pedido (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  pedido_id UUID REFERENCES pedidos(id) ON DELETE CASCADE,
  articulo_id UUID REFERENCES articulos(id),
  entidad_articulo_id UUID REFERENCES entidades_articulos(id),
  cantidad INTEGER NOT NULL DEFAULT 1,
  precio_unitario DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear tabla entidades_articulos si no existe
CREATE TABLE IF NOT EXISTS entidades_articulos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  articulo_id UUID REFERENCES articulos(id) ON DELETE CASCADE,
  codigo_unico VARCHAR(50) UNIQUE NOT NULL,
  estado VARCHAR(50) DEFAULT 'disponible',
  ubicacion VARCHAR(200),
  notas TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices básicos
CREATE INDEX IF NOT EXISTS idx_articulos_categoria ON articulos(categoria_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_usuario ON pedidos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_items_pedido ON items_pedido(pedido_id);

-- Agregar categoria_id si no existe (por si la tabla articulos ya existía sin esta columna)
ALTER TABLE articulos ADD COLUMN IF NOT EXISTS categoria_id UUID REFERENCES categorias(id);

-- Verificar que todo se creó correctamente
SELECT
  '✅ SETUP COMPLETADO - Tablas básicas creadas' AS resultado,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_name IN ('categorias', 'articulos', 'usuarios', 'pedidos', 'items_pedido')) AS tablas_creadas,
  CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'articulos' AND column_name = 'categoria_id')
       THEN '✅ categoria_id existe'
       ELSE '❌ ERROR: categoria_id no se creó'
  END AS categoria_id_status;

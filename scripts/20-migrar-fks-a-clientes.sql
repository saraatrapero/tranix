-- ============================================
-- MIGRACIÓN DE FOREIGN KEYS: usuarios → clientes
-- ============================================

-- IMPORTANTE: Ejecutar DESPUÉS de 19-sistema-usuarios-permisos.sql

-- PASO 1: Actualizar FK en tabla pedidos
ALTER TABLE IF EXISTS pedidos 
  DROP CONSTRAINT IF EXISTS pedidos_usuario_id_fkey,
  ADD CONSTRAINT pedidos_cliente_id_fkey 
    FOREIGN KEY (usuario_id) REFERENCES clientes(id) ON DELETE CASCADE;

-- Renombrar columna para claridad (opcional pero recomendado)
ALTER TABLE pedidos RENAME COLUMN usuario_id TO cliente_id;

-- PASO 2: Actualizar FK en tabla facturas
ALTER TABLE IF EXISTS facturas
  DROP CONSTRAINT IF EXISTS facturas_cliente_id_fkey,
  ADD CONSTRAINT facturas_cliente_id_fkey 
    FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE;

-- PASO 3: Actualizar FK en otras tablas que referencien usuarios
-- (Agregar aquí otras tablas según necesidad)

-- PASO 4: Actualizar índices
DROP INDEX IF EXISTS idx_pedidos_usuario;
CREATE INDEX IF NOT EXISTS idx_pedidos_cliente ON pedidos(cliente_id);

DROP INDEX IF EXISTS idx_facturas_cliente;
CREATE INDEX IF NOT EXISTS idx_facturas_cliente ON facturas(cliente_id);

-- PASO 5: Agregar columna responsable_entrega en albaranes que apunte a usuarios_sistema
ALTER TABLE IF EXISTS albaranes
  DROP COLUMN IF EXISTS responsable_entrega CASCADE;

ALTER TABLE albaranes
  ADD COLUMN responsable_entrega UUID REFERENCES usuarios_sistema(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_albaranes_responsable ON albaranes(responsable_entrega);

-- Verificación
SELECT 'Migración de FKs completada' as mensaje;

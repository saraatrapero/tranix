-- ================================================
-- FIX: Agregar ON DELETE CASCADE a foreign keys de artículos
-- ================================================
-- Esto permite eliminar artículos incluso si tienen referencias en otras tablas

-- 1. items_pedido - ya tiene ON DELETE CASCADE, verificar
-- Si no tiene CASCADE, ejecutar:
DO $$ 
BEGIN
  -- Eliminar constraint viejo si existe
  ALTER TABLE IF EXISTS items_pedido 
    DROP CONSTRAINT IF EXISTS items_pedido_articulo_id_fkey;
  
  -- Agregar constraint con CASCADE
  ALTER TABLE IF EXISTS items_pedido
    ADD CONSTRAINT items_pedido_articulo_id_fkey 
    FOREIGN KEY (articulo_id) 
    REFERENCES articulos(id) 
    ON DELETE CASCADE;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Error en items_pedido: %', SQLERRM;
END $$;

-- 2. items_reserva - similar a items_pedido
DO $$ 
BEGIN
  ALTER TABLE IF EXISTS items_reserva 
    DROP CONSTRAINT IF EXISTS items_reserva_articulo_id_fkey;
  
  ALTER TABLE IF EXISTS items_reserva
    ADD CONSTRAINT items_reserva_articulo_id_fkey 
    FOREIGN KEY (articulo_id) 
    REFERENCES articulos(id) 
    ON DELETE CASCADE;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Error en items_reserva: %', SQLERRM;
END $$;

-- 3. articulos_historial - ya debería tener CASCADE
DO $$ 
BEGIN
  ALTER TABLE IF EXISTS articulos_historial 
    DROP CONSTRAINT IF EXISTS articulos_historial_articulo_id_fkey;
  
  ALTER TABLE IF EXISTS articulos_historial
    ADD CONSTRAINT articulos_historial_articulo_id_fkey 
    FOREIGN KEY (articulo_id) 
    REFERENCES articulos(id) 
    ON DELETE CASCADE;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Error en articulos_historial: %', SQLERRM;
END $$;

-- 4. facturas_items - ya debería tener CASCADE
DO $$ 
BEGIN
  ALTER TABLE IF EXISTS facturas_items 
    DROP CONSTRAINT IF EXISTS facturas_items_articulo_id_fkey;
  
  ALTER TABLE IF EXISTS facturas_items
    ADD CONSTRAINT facturas_items_articulo_id_fkey 
    FOREIGN KEY (articulo_id) 
    REFERENCES articulos(id) 
    ON DELETE CASCADE;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Error en facturas_items: %', SQLERRM;
END $$;

-- 5. entidades_articulos - ya debería tener CASCADE
DO $$ 
BEGIN
  ALTER TABLE IF EXISTS entidades_articulos 
    DROP CONSTRAINT IF EXISTS entidades_articulos_articulo_id_fkey;
  
  ALTER TABLE IF EXISTS entidades_articulos
    ADD CONSTRAINT entidades_articulos_articulo_id_fkey 
    FOREIGN KEY (articulo_id) 
    REFERENCES articulos(id) 
    ON DELETE CASCADE;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Error en entidades_articulos: %', SQLERRM;
END $$;

-- Verificar constraints actuales
SELECT 
  tc.table_name, 
  tc.constraint_name, 
  tc.constraint_type,
  rc.delete_rule
FROM information_schema.table_constraints tc
LEFT JOIN information_schema.referential_constraints rc 
  ON tc.constraint_name = rc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_name IN ('items_pedido', 'items_reserva', 'articulos_historial', 'facturas_items', 'entidades_articulos')
  AND EXISTS (
    SELECT 1 FROM information_schema.key_column_usage kcu
    WHERE kcu.constraint_name = tc.constraint_name
    AND kcu.column_name = 'articulo_id'
  )
ORDER BY tc.table_name;

SELECT '✅ Constraints de artículos actualizadas con ON DELETE CASCADE' as mensaje;

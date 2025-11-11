-- ================================================
-- FIX: Agregar ON DELETE CASCADE a foreign keys de clientes
-- ================================================
-- Esto permite eliminar clientes incluso si tienen referencias en otras tablas
-- NOTA: Normalmente NO queremos eliminar pedidos/reservas al eliminar cliente
-- pero si es el comportamiento deseado, este script lo habilita

-- OPCIÓN 1: Prevenir eliminación si hay pedidos/reservas (RECOMENDADO)
-- En lugar de CASCADE, mantener RESTRICT pero mejorar el mensaje

-- OPCIÓN 2: Permitir eliminación con CASCADE (PELIGROSO - elimina todo)
-- Solo usar si estás seguro de que quieres eliminar todos los pedidos/reservas del cliente

-- ================================================
-- IMPORTANTE: Elige UNA de las dos opciones
-- ================================================

-- OPCIÓN A: ON DELETE RESTRICT con SET NULL para algunos campos (RECOMENDADO)
-- Los pedidos/reservas se mantienen pero el cliente_id se pone NULL

DO $$ 
BEGIN
  -- 1. Pedidos - cambiar a SET NULL o RESTRICT
  ALTER TABLE IF EXISTS pedidos 
    DROP CONSTRAINT IF EXISTS pedidos_cliente_id_fkey;
  
  -- SET NULL: El pedido se mantiene pero sin cliente asociado
  ALTER TABLE IF EXISTS pedidos
    ADD CONSTRAINT pedidos_cliente_id_fkey 
    FOREIGN KEY (cliente_id) 
    REFERENCES clientes(id) 
    ON DELETE SET NULL;  -- El pedido se mantiene, cliente_id se vuelve NULL
    
  RAISE NOTICE '✅ pedidos: cliente_id ahora usa ON DELETE SET NULL';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '❌ Error en pedidos: %', SQLERRM;
END $$;

DO $$ 
BEGIN
  -- 2. Reservas - cambiar a SET NULL
  ALTER TABLE IF EXISTS reservas 
    DROP CONSTRAINT IF EXISTS reservas_cliente_id_fkey;
  
  ALTER TABLE IF EXISTS reservas
    ADD CONSTRAINT reservas_cliente_id_fkey 
    FOREIGN KEY (cliente_id) 
    REFERENCES clientes(id) 
    ON DELETE SET NULL;  -- La reserva se mantiene, cliente_id se vuelve NULL
    
  RAISE NOTICE '✅ reservas: cliente_id ahora usa ON DELETE SET NULL';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '❌ Error en reservas: %', SQLERRM;
END $$;

DO $$ 
BEGIN
  -- 3. Facturas - cambiar a SET NULL
  ALTER TABLE IF EXISTS facturas 
    DROP CONSTRAINT IF EXISTS facturas_cliente_id_fkey;
  
  ALTER TABLE IF EXISTS facturas
    ADD CONSTRAINT facturas_cliente_id_fkey 
    FOREIGN KEY (cliente_id) 
    REFERENCES clientes(id) 
    ON DELETE SET NULL;  -- La factura se mantiene, cliente_id se vuelve NULL
    
  RAISE NOTICE '✅ facturas: cliente_id ahora usa ON DELETE SET NULL';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '❌ Error en facturas: %', SQLERRM;
END $$;

-- ================================================
-- OPCIÓN B (COMENTADA): ON DELETE CASCADE - PELIGROSO
-- ================================================
-- Solo descomenta si estás SEGURO de que quieres eliminar
-- TODOS los pedidos, reservas y facturas cuando elimines un cliente

/*
DO $$ 
BEGIN
  -- PELIGRO: Esto eliminará TODOS los pedidos del cliente
  ALTER TABLE IF EXISTS pedidos 
    DROP CONSTRAINT IF EXISTS pedidos_cliente_id_fkey;
  
  ALTER TABLE IF EXISTS pedidos
    ADD CONSTRAINT pedidos_cliente_id_fkey 
    FOREIGN KEY (cliente_id) 
    REFERENCES clientes(id) 
    ON DELETE CASCADE;  -- ⚠️ ELIMINA todos los pedidos del cliente
    
  RAISE NOTICE '⚠️ pedidos: cliente_id ahora usa ON DELETE CASCADE';
END $$;

DO $$ 
BEGIN
  -- PELIGRO: Esto eliminará TODAS las reservas del cliente
  ALTER TABLE IF EXISTS reservas 
    DROP CONSTRAINT IF EXISTS reservas_cliente_id_fkey;
  
  ALTER TABLE IF EXISTS reservas
    ADD CONSTRAINT reservas_cliente_id_fkey 
    FOREIGN KEY (cliente_id) 
    REFERENCES clientes(id) 
    ON DELETE CASCADE;  -- ⚠️ ELIMINA todas las reservas del cliente
    
  RAISE NOTICE '⚠️ reservas: cliente_id ahora usa ON DELETE CASCADE';
END $$;

DO $$ 
BEGIN
  -- PELIGRO: Esto eliminará TODAS las facturas del cliente
  ALTER TABLE IF EXISTS facturas 
    DROP CONSTRAINT IF EXISTS facturas_cliente_id_fkey;
  
  ALTER TABLE IF EXISTS facturas
    ADD CONSTRAINT facturas_cliente_id_fkey 
    FOREIGN KEY (cliente_id) 
    REFERENCES clientes(id) 
    ON DELETE CASCADE;  -- ⚠️ ELIMINA todas las facturas del cliente
    
  RAISE NOTICE '⚠️ facturas: cliente_id ahora usa ON DELETE CASCADE';
END $$;
*/

-- Verificar constraints actuales
SELECT 
  tc.table_name, 
  tc.constraint_name, 
  kcu.column_name,
  rc.delete_rule as "Regla de eliminación"
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu 
  ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.referential_constraints rc 
  ON tc.constraint_name = rc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_name IN ('pedidos', 'reservas', 'facturas')
  AND kcu.column_name = 'cliente_id'
ORDER BY tc.table_name;

SELECT '✅ Constraints de clientes actualizadas. Pedidos/Reservas/Facturas se mantienen con cliente_id = NULL si se elimina el cliente' as mensaje;

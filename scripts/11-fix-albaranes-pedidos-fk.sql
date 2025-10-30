-- Script de diagnóstico y solución para la FK de albaranes → pedidos

-- 1. Verificar que ambas tablas existen
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'pedidos') THEN
    RAISE EXCEPTION 'La tabla pedidos no existe. Ejecuta primero 05-update-schema-for-reservas.sql';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'albaranes') THEN
    RAISE EXCEPTION 'La tabla albaranes no existe. Ejecuta primero 04-create-facturacion-tables.sql';
  END IF;
  
  RAISE NOTICE 'Ambas tablas existen ✓';
END $$;

-- 2. Verificar la FK actual
SELECT 
  conname AS constraint_name,
  conrelid::regclass AS from_table,
  confrelid::regclass AS to_table,
  a.attname AS from_column
FROM pg_constraint c
JOIN pg_attribute a ON a.attnum = ANY(c.conkey) AND a.attrelid = c.conrelid
WHERE c.contype = 'f' 
  AND conrelid = 'albaranes'::regclass
  AND confrelid = 'pedidos'::regclass;

-- Si la consulta anterior no devuelve filas, la FK no existe o está rota

-- 3. Recrear la FK si es necesario (solo si no existe)
DO $$
BEGIN
  -- Eliminar FK antigua si existe (por si está corrupta)
  IF EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conrelid = 'albaranes'::regclass 
    AND conname LIKE '%pedido%'
  ) THEN
    EXECUTE 'ALTER TABLE albaranes DROP CONSTRAINT IF EXISTS albaranes_pedido_id_fkey';
    RAISE NOTICE 'FK antigua eliminada';
  END IF;
  
  -- Crear FK nueva
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conrelid = 'albaranes'::regclass 
    AND confrelid = 'pedidos'::regclass
  ) THEN
    ALTER TABLE albaranes 
    ADD CONSTRAINT albaranes_pedido_id_fkey 
    FOREIGN KEY (pedido_id) 
    REFERENCES pedidos(id) 
    ON DELETE CASCADE;
    
    RAISE NOTICE 'FK albaranes → pedidos creada ✓';
  ELSE
    RAISE NOTICE 'FK ya existe ✓';
  END IF;
END $$;

-- 4. Refrescar el caché de PostgREST (requiere permisos NOTIFY)
-- Si tienes acceso, descomentar la siguiente línea:
-- NOTIFY pgrst, 'reload schema';

-- MANUAL: Después de ejecutar este script, ve a:
-- Supabase Dashboard → Settings → API → "Reload schema cache"
-- o reinicia tu instancia de Supabase brevemente

SELECT 'Diagnóstico completado. Si el problema persiste, recarga el schema cache en Supabase Dashboard.' AS resultado;

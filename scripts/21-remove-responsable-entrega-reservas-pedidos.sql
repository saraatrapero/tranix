-- ============================================
-- ELIMINAR RESPONSABLE_ENTREGA DE RESERVAS Y PEDIDOS
-- El campo responsable_entrega solo debe estar en albaranes
-- ============================================

-- Eliminar columna de tabla reservas (si existe)
DO $$ 
BEGIN
  -- Comprobar que 'reservas' es una tabla (relkind 'r' = table, 'p' = partitioned table)
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'reservas'
      AND n.nspname = current_schema()
      AND c.relkind IN ('r','p')
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns 
    WHERE table_name = 'reservas'
      AND table_schema = current_schema()
      AND column_name = 'responsable_entrega'
  ) THEN
    ALTER TABLE reservas DROP COLUMN IF EXISTS responsable_entrega;
    RAISE NOTICE 'Columna responsable_entrega eliminada de tabla reservas';
  ELSIF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'reservas'
      AND n.nspname = current_schema()
      AND c.relkind = 'v'
  ) THEN
    RAISE NOTICE 'Objeto ''reservas'' es una VIEW; salto ALTER TABLE para evitar error';
  ELSE
    RAISE NOTICE 'Tabla reservas no encontrada o columna responsable_entrega ausente';
  END IF;
END $$;

-- Eliminar columna de tabla pedidos (si existe)
DO $$ 
BEGIN
  -- Comprobar que 'pedidos' es una tabla (relkind 'r' = table, 'p' = partitioned table)
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'pedidos'
      AND n.nspname = current_schema()
      AND c.relkind IN ('r','p')
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns 
    WHERE table_name = 'pedidos'
      AND table_schema = current_schema()
      AND column_name = 'responsable_entrega'
  ) THEN
    ALTER TABLE pedidos DROP COLUMN IF EXISTS responsable_entrega;
    RAISE NOTICE 'Columna responsable_entrega eliminada de tabla pedidos';
  ELSIF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'pedidos'
      AND n.nspname = current_schema()
      AND c.relkind = 'v'
  ) THEN
    RAISE NOTICE 'Objeto ''pedidos'' es una VIEW; salto ALTER TABLE para evitar error';
  ELSE
    RAISE NOTICE 'Tabla pedidos no encontrada o columna responsable_entrega ausente';
  END IF;
END $$;

-- Verificar que responsable_entrega solo existe en albaranes
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 
    FROM information_schema.columns 
    WHERE table_name = 'albaranes' 
    AND column_name = 'responsable_entrega'
  ) THEN
    RAISE NOTICE '✓ Columna responsable_entrega existe correctamente en tabla albaranes';
  ELSE
    RAISE WARNING '⚠ Columna responsable_entrega NO existe en tabla albaranes (debería existir)';
  END IF;
END $$;

-- ============================================
-- FIN DEL SCRIPT
-- ============================================

SELECT 'Script ejecutado: responsable_entrega eliminado de reservas/pedidos' as mensaje;

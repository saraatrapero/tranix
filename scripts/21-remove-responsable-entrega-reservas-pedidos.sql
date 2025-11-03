-- ============================================
-- ELIMINAR RESPONSABLE_ENTREGA DE RESERVAS Y PEDIDOS
-- El campo responsable_entrega solo debe estar en albaranes
-- ============================================

-- Eliminar columna de tabla reservas (si existe)
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 
    FROM information_schema.columns 
    WHERE table_name = 'reservas' 
    AND column_name = 'responsable_entrega'
  ) THEN
    ALTER TABLE reservas DROP COLUMN responsable_entrega;
    RAISE NOTICE 'Columna responsable_entrega eliminada de tabla reservas';
  ELSE
    RAISE NOTICE 'Columna responsable_entrega no existe en tabla reservas';
  END IF;
END $$;

-- Eliminar columna de tabla pedidos (si existe)
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 
    FROM information_schema.columns 
    WHERE table_name = 'pedidos' 
    AND column_name = 'responsable_entrega'
  ) THEN
    ALTER TABLE pedidos DROP COLUMN responsable_entrega;
    RAISE NOTICE 'Columna responsable_entrega eliminada de tabla pedidos';
  ELSE
    RAISE NOTICE 'Columna responsable_entrega no existe en tabla pedidos';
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

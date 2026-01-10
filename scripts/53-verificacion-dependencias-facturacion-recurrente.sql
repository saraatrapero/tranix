-- ================================================
-- 53 - VERIFICACIÓN DE DEPENDENCIAS PARA FACTURACIÓN RECURRENTE
-- ================================================
-- Verifica que todas las dependencias necesarias estén instaladas
-- antes de ejecutar los scripts de facturación recurrente

-- Verificar que existen las tablas necesarias
DO $$
DECLARE
  v_missing_tables TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- Verificar tabla clientes
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'clientes') THEN
    v_missing_tables := array_append(v_missing_tables, 'clientes');
  END IF;

  -- Verificar tabla pedidos
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'pedidos') THEN
    v_missing_tables := array_append(v_missing_tables, 'pedidos');
  END IF;

  -- Verificar tabla articulos y sus columnas
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'articulos' AND column_name = 'categoria_id') THEN
    v_missing_tables := array_append(v_missing_tables, 'articulos.categoria_id');
  END IF;

  -- Verificar tabla items_pedido
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'items_pedido') THEN
    v_missing_tables := array_append(v_missing_tables, 'items_pedido');
  END IF;

  -- Verificar tabla extras_pedido
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'extras_pedido') THEN
    v_missing_tables := array_append(v_missing_tables, 'extras_pedido');
  END IF;

  -- Verificar tabla tipos_extras
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tipos_extras') THEN
    v_missing_tables := array_append(v_missing_tables, 'tipos_extras');
  END IF;

  IF array_length(v_missing_tables, 1) > 0 THEN
    RAISE EXCEPTION 'Faltan las siguientes tablas/columnas requeridas: %. Por favor ejecute primero el script 01-create-tables.sql para crear todas las tablas con sus columnas correctas', array_to_string(v_missing_tables, ', ');
  END IF;

  RAISE NOTICE '✅ Todas las tablas requeridas existen';
END $$;

-- Verificar que existen las funciones necesarias
DO $$
DECLARE
  v_missing_functions TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- Verificar función recalcular_total_pedido_con_extras
  IF NOT EXISTS (SELECT 1 FROM information_schema.routines WHERE routine_name = 'recalcular_total_pedido_con_extras') THEN
    v_missing_functions := array_append(v_missing_functions, 'recalcular_total_pedido_con_extras');
  END IF;

  IF array_length(v_missing_functions, 1) > 0 THEN
    RAISE EXCEPTION 'Faltan las siguientes funciones requeridas: %. Por favor ejecute primero el script 22-create-extras-tables.sql', array_to_string(v_missing_functions, ', ');
  END IF;

  RAISE NOTICE '✅ Todas las funciones requeridas existen';
END $$;

-- Verificar que existen los tipos de extras necesarios
DO $$
DECLARE
  v_tipos_extras_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_tipos_extras_count FROM tipos_extras;

  IF v_tipos_extras_count = 0 THEN
    RAISE NOTICE '⚠️  No hay tipos de extras configurados. Insertando tipos básicos...';

    INSERT INTO tipos_extras (codigo, nombre, descripcion, precio_base, tipo_calculo, activo)
    VALUES
      ('transporte_entrega', 'Transporte - Entrega', 'Servicio de entrega del material', 50.00, 'fijo', true),
      ('transporte_recogida', 'Transporte - Recogida', 'Servicio de recogida del material', 50.00, 'fijo', true),
      ('mantenimiento', 'Mantenimiento diario', 'Servicio de mantenimiento por día', 30.00, 'dia', true),
      ('montaje', 'Montaje de estructuras', 'Servicio de montaje de estructuras', 150.00, 'fijo', true),
      ('desmontaje', 'Desmontaje de estructuras', 'Servicio de desmontaje de estructuras', 100.00, 'fijo', true),
      ('limpieza', 'Limpieza post-evento', 'Servicio de limpieza después del evento', 80.00, 'fijo', true);

    RAISE NOTICE '✅ Tipos de extras básicos insertados';
  ELSE
    RAISE NOTICE '✅ Ya existen % tipos de extras configurados', v_tipos_extras_count;
  END IF;
END $$;

-- Mensaje de confirmación
SELECT
  '53 - Verificación de dependencias completada exitosamente' AS resultado,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%extras%') AS tablas_extras,
  (SELECT COUNT(*) FROM tipos_extras) AS tipos_extras_configurados,
  (SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema = 'public' AND routine_name LIKE '%extras%') AS funciones_extras;

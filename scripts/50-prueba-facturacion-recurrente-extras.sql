-- ================================================
-- 50 - PRUEBA FACTURACIÓN RECURRENTE CON EXTRAS
-- ================================================
-- Script para probar que la facturación recurrente incluye correctamente
-- los extras en el cálculo de totales

-- Limpiar datos de prueba anteriores
DELETE FROM facturas_recurrentes WHERE pedido_id IN (
  SELECT id FROM pedidos WHERE numero_pedido = 'PED-TEST-RECURRENTE'
);
DELETE FROM facturacion_recurrente WHERE pedido_id IN (
  SELECT id FROM pedidos WHERE numero_pedido = 'PED-TEST-RECURRENTE'
);
DELETE FROM extras_pedido WHERE pedido_id IN (
  SELECT id FROM pedidos WHERE numero_pedido = 'PED-TEST-RECURRENTE'
);
DELETE FROM items_pedido WHERE pedido_id IN (
  SELECT id FROM pedidos WHERE numero_pedido = 'PED-TEST-RECURRENTE'
);
DELETE FROM pedidos WHERE numero_pedido = 'PED-TEST-RECURRENTE';
DELETE FROM clientes WHERE email = 'test@facturacion.com';
DELETE FROM usuarios WHERE email = 'test@facturacion.com';
DELETE FROM articulos WHERE nombre IN ('Artículo 1', 'Artículo 2');

-- Crear datos de prueba
DO $$
DECLARE
  v_usuario_id UUID;
  v_cliente_id UUID;
  v_pedido_id UUID;
  v_facturacion_id UUID;
  v_factura_recurrente_id UUID;
  v_total_pedido DECIMAL;
  v_subtotal DECIMAL;
  v_iva DECIMAL;
  v_total DECIMAL;
BEGIN
  -- Crear usuario de prueba
  INSERT INTO usuarios (nombre, apellido, email, telefono, calle, ciudad, codigo_postal)
  VALUES ('Cliente Facturación Recurrente', '', 'test@facturacion.com', '666123456', 'Calle Test 123', 'Madrid', '28001')
  RETURNING id INTO v_usuario_id;

  -- Crear cliente de prueba
  INSERT INTO clientes (nombre, email, telefono, calle, ciudad, codigo_postal)
  VALUES ('Cliente Facturación Recurrente', 'test@facturacion.com', '666123456', 'Calle Test 123', 'Madrid', '28001')
  RETURNING id INTO v_cliente_id;

  -- Crear pedido de prueba (60 días)
  INSERT INTO pedidos (
    numero_pedido, usuario_id, fecha_inicio, fecha_fin,
    estado, subtotal, iva, total
  )
  VALUES (
    'PED-TEST-RECURRENTE',
    v_usuario_id,
    CURRENT_DATE,
    CURRENT_DATE + INTERVAL '60 days',
    'confirmado',
    3000.00,  -- subtotal sin IVA
    630.00,   -- IVA 21%
    3630.00   -- total con IVA
  )
  RETURNING id INTO v_pedido_id;

  -- Crear artículos de prueba
  INSERT INTO articulos (codigo, nombre, descripcion, precio_dia, tipo_precio, cantidad_total, activo)
  VALUES
    ('ART001', 'Artículo 1', 'Artículo de prueba 1', 200.00, 'dia', 100, true),
    ('ART002', 'Artículo 2', 'Artículo de prueba 2', 200.00, 'dia', 50, true);

  -- Agregar items al pedido
  INSERT INTO items_pedido (pedido_id, articulo_id, cantidad, precio_unitario, subtotal)
  SELECT
    v_pedido_id,
    a.id,
    CASE WHEN a.nombre = 'Artículo 1' THEN 10 ELSE 5 END,
    200.00,
    CASE WHEN a.nombre = 'Artículo 1' THEN 2000.00 ELSE 1000.00 END
  FROM articulos a
  WHERE a.nombre IN ('Artículo 1', 'Artículo 2');

  -- Agregar extras al pedido
  INSERT INTO extras_pedido (pedido_id, nombre, cantidad, precio_unitario, tipo_calculo, subtotal)
  VALUES
    (v_pedido_id, 'Transporte - Entrega', 1, 50.00, 'fijo', 50.00),
    (v_pedido_id, 'Mantenimiento diario', 60, 30.00, 'dia', 1800.00);

  -- Recalcular totales del pedido (debería incluir items + extras)
  PERFORM recalcular_total_pedido_con_extras(v_pedido_id);

  -- Obtener total del pedido
  SELECT total INTO v_total_pedido FROM pedidos WHERE id = v_pedido_id;

  -- Activar facturación recurrente mensual
  SELECT activar_facturacion_recurrente(v_pedido_id, 'mensual', 1, 'Prueba facturación recurrente')
  INTO v_facturacion_id;

  -- Probar cálculo de total para un período (primer mes: 30 días de 60 totales)
  SELECT * INTO v_subtotal, v_iva, v_total
  FROM calcular_total_periodo_facturacion(
    v_pedido_id,
    CURRENT_DATE,
    (CURRENT_DATE + INTERVAL '29 days')::DATE
  );

  -- RAISE NOTICE 'Total pedido completo: % (items + extras + IVA)', v_total_pedido;
  -- RAISE NOTICE 'Período de 30 días (50%): subtotal=%, iva=%, total=%',
  --   ROUND(v_subtotal, 2), ROUND(v_iva, 2), ROUND(v_total, 2);

  -- Generar factura del período
  SELECT generar_factura_periodo(v_facturacion_id) INTO v_factura_recurrente_id;

  -- RAISE NOTICE 'Factura recurrente generada con ID: %', v_factura_recurrente_id;

  -- Verificar que la factura incluye extras
  SELECT subtotal, iva, total INTO v_subtotal, v_iva, v_total
  FROM facturas_recurrentes WHERE id = v_factura_recurrente_id;

  -- RAISE NOTICE 'Factura generada - subtotal: %, iva: %, total: %', v_subtotal, v_iva, v_total;

END $$;

-- Verificar resultados
SELECT
  'Prueba completada - verificar que los totales incluyen extras' AS resultado,
  (SELECT COUNT(*) FROM facturacion_recurrente WHERE activa = true) AS configuraciones_activas,
  (SELECT COUNT(*) FROM facturas_recurrentes WHERE estado = 'generada') AS facturas_generadas,
  (SELECT ROUND(total, 2) FROM pedidos WHERE numero_pedido = 'PED-TEST-RECURRENTE') AS total_pedido_completo,
  (SELECT ROUND(SUM(total), 2) FROM facturas_recurrentes WHERE estado = 'generada') AS total_facturas_generadas;

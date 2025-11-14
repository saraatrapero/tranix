-- ================================================
-- 51 - DIAGNÓSTICO FACTURACIÓN RECURRENTE CON EXTRAS
-- ================================================
-- Verifica que la facturación recurrente incluye correctamente los extras

-- Verificar estructura de tablas
SELECT
  'facturacion_recurrente' AS tabla,
  COUNT(*) AS registros
FROM facturacion_recurrente
UNION ALL
SELECT
  'facturas_recurrentes' AS tabla,
  COUNT(*) AS registros
FROM facturas_recurrentes;

-- Verificar funciones existentes
SELECT
  proname AS funcion,
  pg_get_function_identity_arguments(oid) AS argumentos
FROM pg_proc
WHERE proname IN (
  'pedido_requiere_facturacion_recurrente',
  'activar_facturacion_recurrente',
  'calcular_total_periodo_facturacion',
  'generar_factura_periodo',
  'procesar_facturas_recurrentes_pendientes'
)
ORDER BY proname;

-- Probar cálculo de total con un pedido existente que tenga extras
DO $$
DECLARE
  v_pedido_id UUID;
  v_subtotal DECIMAL;
  v_iva DECIMAL;
  v_total DECIMAL;
  v_total_pedido DECIMAL;
BEGIN
  -- Buscar un pedido con extras
  SELECT p.id, p.total
  INTO v_pedido_id, v_total_pedido
  FROM pedidos p
  WHERE EXISTS (
    SELECT 1 FROM extras_pedido ep WHERE ep.pedido_id = p.id
  )
  LIMIT 1;

  IF v_pedido_id IS NOT NULL THEN
    RAISE NOTICE 'Probando con pedido ID: %, total actual: €%', v_pedido_id, v_total_pedido;

    -- Calcular total prorrateado para 15 días
    SELECT * INTO v_subtotal, v_iva, v_total
    FROM calcular_total_periodo_facturacion(
      v_pedido_id,
      CURRENT_DATE,
      CURRENT_DATE + INTERVAL '14 days'
    );

    RAISE NOTICE 'Período de 15 días: subtotal=€%, iva=€%, total=€%',
      ROUND(v_subtotal, 2), ROUND(v_iva, 2), ROUND(v_total, 2);

    -- Verificar que incluye extras
    RAISE NOTICE 'Extras en el pedido: %',
      (SELECT COUNT(*) FROM extras_pedido WHERE pedido_id = v_pedido_id);

    RAISE NOTICE 'Total extras: €%',
      (SELECT SUM(subtotal) FROM extras_pedido WHERE pedido_id = v_pedido_id);

  ELSE
    RAISE NOTICE 'No se encontraron pedidos con extras para probar';
  END IF;
END $$;

-- Verificar que las funciones calculan correctamente
SELECT
  'Diagnóstico completado - verificar que los totales incluyen extras' AS resultado;</content>
<parameter name="filePath">vscode-vfs://github/saraatrapero/tranix/scripts/51-diagnostico-facturacion-recurrente-extras.sql
-- Verificar items del pedido específico
SELECT
  p.id,
  p.numero_pedido,
  p.estado,
  COUNT(ip.*) as num_items,
  p.total,
  p.subtotal,
  p.iva,
  p.fecha_inicio,
  p.fecha_fin,
  p.fecha_fin - p.fecha_inicio as dias_totales
FROM pedidos p
LEFT JOIN items_pedido ip ON p.id = ip.pedido_id
WHERE p.id = '858c6646-6322-44e3-879d-1b0477994416'
GROUP BY p.id, p.numero_pedido, p.estado, p.total, p.subtotal, p.iva, p.fecha_inicio, p.fecha_fin;

-- Ver detalles de items
SELECT
  ip.*,
  ip.cantidad * ip.precio_unitario * (p.fecha_fin - p.fecha_inicio) as calculo_manual_subtotal
FROM items_pedido ip
JOIN pedidos p ON ip.pedido_id = p.id
WHERE ip.pedido_id = '858c6646-6322-44e3-879d-1b0477994416';

-- Ver si hay extras del pedido
-- SELECT * FROM extras_pedido WHERE pedido_id = '858c6646-6322-44e3-879d-1b0477994416';
-- Diagnóstico: mostrar columnas reales de la tabla extras_pedido
SELECT column_name FROM information_schema.columns WHERE table_name = 'extras_pedido';

-- Luego sustituye NOMBRE_CORRECTO en la consulta de abajo por el nombre real de la columna que relacione con el pedido
-- SELECT * FROM extras_pedido WHERE NOMBRE_CORRECTO = '858c6646-6322-44e3-879d-1b0477994416';

-- Verificar cálculo de período de facturación (ejemplo para enero 2025)
SELECT
  pedido_id,
  (121.00 / 1.21) * (31.0 / 60.0) as subtotal_prorrateado_enero,
  ((121.00 / 1.21) * (31.0 / 60.0)) * 0.21 as iva_prorrateado_enero,
  ((121.00 / 1.21) * (31.0 / 60.0)) + (((121.00 / 1.21) * (31.0 / 60.0)) * 0.21) as total_prorrateado_enero
FROM pedidos
WHERE id = '858c6646-6322-44e3-879d-1b0477994416';

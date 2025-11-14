-- Verificar items del pedido específico
SELECT
  p.id,
  p.numero_pedido,
  p.estado,
  COUNT(ip.*) as num_items,
  p.total,
  p.subtotal,
  p.iva
FROM pedidos p
LEFT JOIN items_pedido ip ON p.id = ip.pedido_id
WHERE p.id = '858c6646-6322-44e3-879d-1b0477994416'
GROUP BY p.id, p.numero_pedido, p.estado, p.total, p.subtotal, p.iva;

-- Ver detalles de items
SELECT * FROM items_pedido WHERE pedido_id = '858c6646-6322-44e3-879d-1b0477994416';

-- Ver si hay extras
SELECT * FROM extras_pedido WHERE pedido_id = '858c6646-6322-44e3-879d-1b0477994416';
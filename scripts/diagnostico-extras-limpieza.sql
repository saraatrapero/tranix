-- DIAGNÓSTICO: Verificar nombres de extras almacenados
SELECT
  ep.id,
  ep.nombre,
  ep.tipo_extra_id,
  ep.cantidad,
  ep.precio_unitario,
  ep.subtotal,
  p.numero_pedido,
  p.fecha_inicio,
  p.fecha_fin
FROM extras_pedido ep
JOIN pedidos p ON ep.pedido_id = p.id
ORDER BY p.created_at DESC, ep.nombre;

-- Verificar si hay extras de limpieza
SELECT
  'Total extras' as tipo,
  COUNT(*) as cantidad
FROM extras_pedido
UNION ALL
SELECT
  'Extras de limpieza' as tipo,
  COUNT(*) as cantidad
FROM extras_pedido
WHERE nombre ILIKE '%limpieza%'
UNION ALL
SELECT
  'Extras "Limpieza post-evento"' as tipo,
  COUNT(*) as cantidad
FROM extras_pedido
WHERE nombre = 'Limpieza post-evento';

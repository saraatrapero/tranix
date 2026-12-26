-- SOLO CONSULTA: no cambia nada. Lista las líneas guardadas «por día» cuyo precio es en realidad
-- el de otra tarifa del artículo (por mes, por evento…): se cobraron multiplicadas por los días.
-- Para corregir una: abrir la reserva o el pedido en «Editar», agregar de nuevo el artículo, que ya entra
-- con su tarifa, y quitar la línea antigua. Las facturas ya emitidas hay que rectificarlas aparte.

WITH lineas AS (
  SELECT 'reserva' AS documento, r.numero_reserva AS numero, r.cliente_nombre, r.estado, r.fecha_inicio, r.fecha_fin,
         i.articulo_id, i.cantidad, i.precio_unitario, i.tipo_facturacion
  FROM items_reserva i JOIN reservas r ON r.id = i.reserva_id
  UNION ALL
  SELECT 'pedido', p.numero_pedido, p.cliente_nombre, p.estado, p.fecha_inicio, p.fecha_fin,
         i.articulo_id, i.cantidad, i.precio_unitario, i.tipo_facturacion
  FROM items_pedido i JOIN pedidos p ON p.id = i.pedido_id
)
SELECT l.documento, l.numero, l.cliente_nombre, l.estado, l.fecha_inicio, l.fecha_fin,
       a.nombre AS articulo, l.cantidad, l.precio_unitario, string_agg(t.key, ', ') AS tarifa_que_coincide
FROM lineas l
JOIN articulos a ON a.id = l.articulo_id
CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(a.precios) = 'object' THEN a.precios ELSE '{}'::jsonb END) AS t
WHERE COALESCE(l.tipo_facturacion, 'dia') = 'dia'
  AND t.key <> 'dia'
  AND t.value->>'activo' = 'true'
  AND (t.value->>'valor')::numeric = l.precio_unitario
  AND NOT (COALESCE(a.precios->'dia'->>'activo', 'false') = 'true' AND COALESCE((a.precios->'dia'->>'valor')::numeric, 0) = l.precio_unitario)
GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9
ORDER BY l.fecha_inicio DESC;

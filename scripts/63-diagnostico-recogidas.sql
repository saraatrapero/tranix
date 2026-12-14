-- 63-diagnostico-recogidas.sql
-- 1) DIAGNÓSTICO (solo lectura): cuántos albaranes hay de cada tipo
SELECT tipo, count(*) AS total
FROM albaranes
WHERE es_subalbaran IS NULL OR es_subalbaran = false
GROUP BY tipo ORDER BY tipo;

-- 2) Pedidos que tienen albarán de entrega pero NO de recogida
SELECT p.numero_pedido, p.cliente_nombre, p.fecha_inicio, p.fecha_fin
FROM pedidos p
WHERE EXISTS (SELECT 1 FROM albaranes a WHERE a.pedido_id = p.id AND a.tipo = 'entrega')
  AND NOT EXISTS (SELECT 1 FROM albaranes a WHERE a.pedido_id = p.id AND a.tipo = 'recogida')
ORDER BY p.fecha_inicio;

-- 3) CORRECCIÓN: crea el albarán de recogida que falta (ejecutar solo si el punto 2 devuelve filas).
--    Se comenta para que no se ejecute sin querer: quita los "--" de las líneas siguientes.
-- INSERT INTO albaranes (numero_albaran, pedido_id, tipo, fecha_emision, fecha_entrega, direccion_entrega, estado, observaciones)
-- SELECT e.numero_albaran || '-R', e.pedido_id, 'recogida', NOW(), COALESCE(p.fecha_fin, e.fecha_entrega), e.direccion_entrega, 'pendiente', 'Albaran de recogida (creado a posteriori)'
-- FROM albaranes e
-- JOIN pedidos p ON p.id = e.pedido_id
-- WHERE e.tipo = 'entrega' AND (e.es_subalbaran IS NULL OR e.es_subalbaran = false)
--   AND NOT EXISTS (SELECT 1 FROM albaranes a WHERE a.pedido_id = e.pedido_id AND a.tipo = 'recogida')
--   AND NOT EXISTS (SELECT 1 FROM albaranes a WHERE a.numero_albaran = e.numero_albaran || '-R');

-- ================================================
-- DIAGNÓSTICO: Verificar cálculo de totales en pedidos
-- ================================================

-- Verificar pedidos recientes con sus items y extras
SELECT
    'Pedidos con cálculo de totales:' as seccion,
    p.id,
    p.numero_pedido,
    p.estado,
    p.subtotal as subtotal_pedido,
    p.iva,
    p.total as total_pedido,
    COALESCE(SUM(ip.subtotal), 0) as total_items_calculado,
    COALESCE(SUM(ep.subtotal), 0) as total_extras_calculado,
    (COALESCE(SUM(ip.subtotal), 0) + COALESCE(SUM(ep.subtotal), 0)) as subtotal_calculado,
    ((COALESCE(SUM(ip.subtotal), 0) + COALESCE(SUM(ep.subtotal), 0)) * 1.21) as total_calculado
FROM pedidos p
LEFT JOIN items_pedido ip ON p.id = ip.pedido_id
LEFT JOIN extras_pedido ep ON p.id = ep.pedido_id
WHERE p.created_at >= NOW() - INTERVAL '1 day'
GROUP BY p.id, p.numero_pedido, p.estado, p.subtotal, p.iva, p.total
ORDER BY p.created_at DESC;

-- Verificar si los albaranes se crearon
SELECT
    'Albaranes creados para pedidos recientes:' as seccion,
    p.numero_pedido,
    COUNT(a.id) as num_albaranes,
    COUNT(CASE WHEN a.es_subalbaran THEN 1 END) as num_subalbaranes,
    STRING_AGG(a.numero_albaran, ', ') as albaranes
FROM pedidos p
LEFT JOIN albaranes a ON p.id = a.pedido_id
WHERE p.created_at >= NOW() - INTERVAL '1 day'
GROUP BY p.id, p.numero_pedido
ORDER BY p.created_at DESC;

SELECT '✅ Diagnóstico completado' as status;

-- ================================================
-- PRUEBA: Ejecutar crear_albaranes_completos con un pedido real
-- ================================================

-- Buscar un pedido con extras para probar
SELECT
    'Pedido para probar:' as info,
    p.id,
    p.numero_pedido,
    COUNT(ep.id) as num_extras,
    STRING_AGG(ep.nombre || '(' || ep.cantidad || ')', ', ') as extras
FROM pedidos p
JOIN extras_pedido ep ON p.id = ep.pedido_id
WHERE p.estado = 'pendiente'
GROUP BY p.id, p.numero_pedido
HAVING COUNT(ep.id) > 0
ORDER BY p.created_at DESC
LIMIT 1;

-- Si hay un pedido, ejecuta la función (reemplaza el UUID con uno real de arriba)
-- SELECT * FROM crear_albaranes_completos('UUID_DEL_PEDIDO_AQUI');

-- Verificar que se crearon albaranes después de ejecutar la función
SELECT
    'Albaranes creados:' as info,
    a.numero_albaran,
    a.tipo,
    a.es_subalbaran,
    a.tipo_servicio,
    a.estado
FROM albaranes a
WHERE a.created_at >= NOW() - INTERVAL '1 minute'
ORDER BY a.created_at DESC;

SELECT '✅ Prueba completada' as status;

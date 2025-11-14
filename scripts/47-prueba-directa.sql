-- ================================================
-- PRUEBA DIRECTA: Ejecutar función con pedido conocido
-- ================================================

-- Buscar el pedido más reciente con extras
SELECT
    'Pedido más reciente con extras:' as info,
    p.id,
    p.numero_pedido,
    COUNT(ep.id) as num_extras,
    STRING_AGG(ep.nombre || '(' || ep.cantidad || ')', ', ') as extras
FROM pedidos p
JOIN extras_pedido ep ON p.id = ep.pedido_id
WHERE p.estado = 'pendiente'
GROUP BY p.id, p.numero_pedido
ORDER BY p.created_at DESC
LIMIT 1;

-- Si hay un pedido, descomenta y ejecuta la función
-- SELECT * FROM crear_albaranes_completos('COLOCA_AQUI_EL_UUID_DEL_PEDIDO');

-- Verificar qué se creó después de ejecutar la función
-- SELECT 'Albaranes creados:' as info, COUNT(*) as total FROM albaranes WHERE created_at >= NOW() - INTERVAL '1 minute';

SELECT '✅ Listo para probar' as status;

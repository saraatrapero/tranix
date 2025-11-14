-- ================================================
-- PRUEBA: Verificar funcionamiento de crear_albaranes_completos
-- ================================================

-- Primero, verificar que la función existe
SELECT
    'Función existe:' as check,
    proname,
    pg_get_function_identity_arguments(oid) as argumentos
FROM pg_proc
WHERE proname = 'crear_albaranes_completos';

-- Verificar que hay pedidos con extras para probar
SELECT
    'Pedidos con extras:' as check,
    p.id,
    p.numero_pedido,
    COUNT(ep.id) as num_extras,
    STRING_AGG(ep.tipo_extra || '(' || ep.cantidad || ')', ', ') as extras
FROM pedidos p
LEFT JOIN extras_pedido ep ON p.id = ep.pedido_id
WHERE p.estado = 'pendiente'
GROUP BY p.id, p.numero_pedido
HAVING COUNT(ep.id) > 0
ORDER BY p.created_at DESC
LIMIT 5;

-- Si hay pedidos, probar la función (descomenta la línea siguiente y reemplaza el UUID)
-- SELECT * FROM crear_albaranes_completos('UUID_DEL_PEDIDO_AQUI');

SELECT '✅ Script de verificación completado' as status;
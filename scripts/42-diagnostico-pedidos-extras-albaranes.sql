-- ================================================
-- DIAGNÓSTICO COMPLETO: Pedidos, extras y albaranes
-- ================================================

-- 1. Verificar pedidos recientes con sus extras
SELECT
    'Pedidos con extras:' as seccion,
    p.id,
    p.numero_pedido,
    p.estado,
    p.fecha_inicio,
    p.fecha_fin,
    CONCAT(p.calle, ', ', p.codigo_postal, ', ', p.ciudad) as direccion,
    COUNT(ep.id) as total_extras,
    STRING_AGG(
        ep.nombre || ' (cant: ' || COALESCE(ep.cantidad, 1) || ', precio: ' || ep.precio_unitario || ')',
        ' | '
    ) as detalle_extras
FROM pedidos p
LEFT JOIN extras_pedido ep ON p.id = ep.pedido_id
WHERE p.created_at >= NOW() - INTERVAL '7 days'
GROUP BY p.id, p.numero_pedido, p.estado, p.fecha_inicio, p.fecha_fin, p.calle, p.codigo_postal, p.ciudad
ORDER BY p.created_at DESC;

-- 2. Verificar albaranes creados recientemente
SELECT
    'Albaranes recientes:' as seccion,
    a.id,
    a.numero_albaran,
    a.pedido_id,
    a.tipo,
    a.es_subalbaran,
    a.albaran_padre_id,
    a.tipo_servicio,
    a.estado,
    a.fecha_entrega,
    p.numero_pedido
FROM albaranes a
JOIN pedidos p ON a.pedido_id = p.id
WHERE a.created_at >= NOW() - INTERVAL '7 days'
ORDER BY a.created_at DESC;

-- 3. Verificar jerarquía de albaranes (usando la vista)
SELECT
    'Jerarquía de albaranes:' as seccion,
    id,
    numero_albaran,
    tipo,
    es_subalbaran,
    descripcion_tipo,
    numero_albaran_padre
FROM vista_albaranes_jerarquia
WHERE id IN (
    SELECT id FROM albaranes
    WHERE created_at >= NOW() - INTERVAL '7 days'
)
ORDER BY
    COALESCE(albaran_padre_id, id),
    es_subalbaran,
    numero_limpieza;

-- 4. Verificar si las funciones existen
SELECT
    'Funciones disponibles:' as seccion,
    proname as nombre_funcion,
    pg_get_function_identity_arguments(oid) as argumentos
FROM pg_proc
WHERE proname IN ('crear_albaranes_completos', 'crear_albaranes_con_limpiezas')
ORDER BY proname;

SELECT '✅ Diagnóstico completado' as status;

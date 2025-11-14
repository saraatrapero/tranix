-- ================================================
-- DEBUG: Ver qué extras encuentra la función
-- ================================================

-- Simular lo que hace la función: buscar extras de un pedido específico
-- Reemplaza 'PEDIDO_UUID_AQUI' con un UUID real de pedido

DO $$
DECLARE
    pedido_uuid UUID := 'PEDIDO_UUID_AQUI'; -- Reemplaza con un UUID real
    v_extra RECORD;
    contador INTEGER := 0;
BEGIN
    RAISE NOTICE '=== DEBUG: Buscando extras para pedido % ===', pedido_uuid;

    -- Verificar que el pedido existe
    IF NOT EXISTS (SELECT 1 FROM pedidos WHERE id = pedido_uuid) THEN
        RAISE NOTICE '❌ Pedido no encontrado';
        RETURN;
    END IF;

    RAISE NOTICE '✅ Pedido encontrado';

    -- Mostrar todos los extras del pedido
    FOR v_extra IN
        SELECT
            ep.id,
            ep.tipo_extra_id,
            ep.nombre as tipo_extra,
            ep.cantidad,
            ep.descripcion,
            ep.precio_unitario as precio_base,
            ep.subtotal
        FROM extras_pedido ep
        WHERE ep.pedido_id = pedido_uuid
        ORDER BY
            CASE ep.nombre
                WHEN 'Transporte de ida' THEN 1
                WHEN 'Montaje' THEN 2
                WHEN 'Limpieza' THEN 3
                WHEN 'Desmontaje' THEN 4
                WHEN 'Transporte de vuelta' THEN 5
                ELSE 6
            END
    LOOP
        contador := contador + 1;
        RAISE NOTICE 'Extra %: % (cantidad: %, tipo_extra_id: %)',
            contador, v_extra.tipo_extra, v_extra.cantidad, v_extra.tipo_extra_id;
    END LOOP;

    IF contador = 0 THEN
        RAISE NOTICE '❌ No se encontraron extras para este pedido';
    ELSE
        RAISE NOTICE '✅ Se encontraron % extras', contador;
    END IF;
END $$;

-- También mostrar todos los nombres de extras que existen
SELECT
    'Nombres de extras existentes:' as info,
    DISTINCT nombre,
    COUNT(*) as cantidad
FROM extras_pedido
GROUP BY nombre
ORDER BY nombre;

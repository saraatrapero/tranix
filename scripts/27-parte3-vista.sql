-- ================================================
-- PARTE 3: Vista
-- ================================================

-- Eliminar vista si existe para evitar conflictos
DROP VIEW IF EXISTS vista_albaranes_jerarquia CASCADE;

-- Crear vista para consultas rápidas
CREATE VIEW vista_albaranes_jerarquia AS
SELECT
  a.id,
  a.numero_albaran,
  a.tipo,
  a.pedido_id,
  a.fecha_emision,
  a.fecha_entrega,
  a.estado,
  a.firma_cliente,
  a.es_subalbaran,
  a.albaran_padre_id,
  a.numero_limpieza,
  CASE
    WHEN a.es_subalbaran THEN 'Limpieza #' || a.numero_limpieza
    ELSE 'Albarán Principal'
  END as descripcion_tipo,
  padre.numero_albaran as numero_albaran_padre
FROM albaranes a
LEFT JOIN albaranes padre ON a.albaran_padre_id = padre.id
ORDER BY
  COALESCE(a.albaran_padre_id, a.id),
  a.es_subalbaran,
  a.numero_limpieza;

SELECT '✅ Parte 3 completada: vista creada' as status;

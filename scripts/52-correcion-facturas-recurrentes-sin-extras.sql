-- ================================================
-- 52 - CORRECCIÓN FACTURAS RECURRENTES SIN EXTRAS
-- ================================================
-- Corrige facturas recurrentes existentes que no incluyeron extras
-- en el cálculo de totales

-- Ejecutar corrección
SELECT corregir_facturas_recurrentes_sin_extras() AS facturas_corregidas;

-- Verificar resultados
SELECT
  'Corrección completada' AS estado,
  COUNT(*) AS total_facturas_recurrentes,
  COUNT(CASE WHEN estado = 'generada' THEN 1 END) AS facturas_generadas,
  ROUND(SUM(total), 2) AS total_facturado,
  ROUND(SUM(iva), 2) AS total_iva
FROM facturas_recurrentes;

-- Mostrar detalle de facturas corregidas
SELECT
  fr.id,
  p.numero_pedido,
  fr.periodo_inicio,
  fr.periodo_fin,
  ROUND(fr.subtotal, 2) AS subtotal,
  ROUND(fr.iva, 2) AS iva,
  ROUND(fr.total, 2) AS total,
  fr.estado
FROM facturas_recurrentes fr
JOIN facturacion_recurrente f ON fr.facturacion_recurrente_id = f.id
JOIN pedidos p ON f.pedido_id = p.id
ORDER BY fr.created_at DESC
LIMIT 10;</content>
<parameter name="filePath">vscode-vfs://github/saraatrapero/tranix/scripts/52-correcion-facturas-recurrentes-sin-extras.sql
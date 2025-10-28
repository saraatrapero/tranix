-- Backfill de albaranes (entrega y recogida) por pedido
-- Seguro para ejecutar múltiples veces: solo crea los que faltan
-- Requisitos: tabla albaranes con columna 'tipo' ('entrega'|'recogida') y 'numero_albaran' único

BEGIN;

-- Helper: dirección no vacía
-- Nota: direccion_entrega es NOT NULL, así que usamos 'N/D' si viene vacía

-- 1) Crear albaranes de ENTREGA faltantes
WITH last AS (
  SELECT COALESCE(MAX(split_part(numero_albaran,'-',3)::int), 0) AS last
  FROM albaranes
  WHERE split_part(numero_albaran,'-',2) = TO_CHAR(CURRENT_DATE, 'YYYY')
),
missing AS (
  SELECT 
    p.id AS pedido_id,
    COALESCE(NULLIF(TRIM(CONCAT_WS(', ', p.calle, p.codigo_postal, p.ciudad)), ''), 'N/D') AS direccion,
    COALESCE(p.fecha_inicio, p.fecha_entrega) AS fecha_albaran,
    ROW_NUMBER() OVER (ORDER BY p.id) AS rn
  FROM pedidos p
  LEFT JOIN albaranes a ON a.pedido_id = p.id AND a.tipo = 'entrega'
  WHERE a.id IS NULL
),
ins AS (
  INSERT INTO albaranes (
    numero_albaran, pedido_id, tipo, fecha_emision, fecha_entrega, direccion_entrega, estado
  )
  SELECT 
    'ALB-' || TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || LPAD((l.last + m.rn)::text, 4, '0') AS numero,
    m.pedido_id,
    'entrega',
    CURRENT_DATE,
    m.fecha_albaran,
    m.direccion,
    'pendiente'
  FROM missing m CROSS JOIN last l
  RETURNING id
)
SELECT COUNT(*) AS creados_entrega FROM ins;

-- 2) Crear albaranes de RECOGIDA faltantes
WITH last AS (
  SELECT COALESCE(MAX(split_part(numero_albaran,'-',3)::int), 0) AS last
  FROM albaranes
  WHERE split_part(numero_albaran,'-',2) = TO_CHAR(CURRENT_DATE, 'YYYY')
),
missing AS (
  SELECT 
    p.id AS pedido_id,
    COALESCE(NULLIF(TRIM(CONCAT_WS(', ', p.calle, p.codigo_postal, p.ciudad)), ''), 'N/D') AS direccion,
    COALESCE(p.fecha_fin, p.fecha_devolucion) AS fecha_albaran,
    ROW_NUMBER() OVER (ORDER BY p.id) AS rn
  FROM pedidos p
  LEFT JOIN albaranes a ON a.pedido_id = p.id AND a.tipo = 'recogida'
  WHERE a.id IS NULL
),
ins AS (
  INSERT INTO albaranes (
    numero_albaran, pedido_id, tipo, fecha_emision, fecha_entrega, direccion_entrega, estado
  )
  SELECT 
    'ALB-' || TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || LPAD((l.last + m.rn)::text, 4, '0') AS numero,
    m.pedido_id,
    'recogida',
    CURRENT_DATE,
    m.fecha_albaran,
    m.direccion,
    'pendiente'
  FROM missing m CROSS JOIN last l
  RETURNING id
)
SELECT COUNT(*) AS creados_recogida FROM ins;

COMMIT;

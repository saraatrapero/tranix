-- 62-fix-direccion-albaranes.sql
-- Problema: crear_albaranes_completos() construía la dirección con calle || ', ' || cp || ', ' || ciudad.
-- Si faltaba UN solo dato (p. ej. el CP) el resultado era NULL y se guardaba el texto
-- "Direccion no especificada", que además tapaba la dirección real del pedido en Servicios.
-- Este script (idempotente):
--   1) Arregla los albaranes existentes SIN firmar copiando la dirección del pedido.
--   2) Crea un trigger que rellena direccion_entrega desde el pedido cuando llega vacía o con el texto de relleno,
--      sin tener que tocar las funciones que crean los albaranes.

CREATE OR REPLACE FUNCTION direccion_pedido_texto(p pedidos)
RETURNS TEXT AS $$
  SELECT NULLIF(
    concat_ws(', ',
      NULLIF(btrim(p.calle), ''),
      NULLIF(btrim(concat_ws(' ', NULLIF(btrim(p.codigo_postal), ''), NULLIF(btrim(p.ciudad), ''))), '')
    ), '')
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION albaranes_completar_direccion()
RETURNS TRIGGER AS $$
DECLARE
  v_dir TEXT;
BEGIN
  IF NEW.direccion_entrega IS NULL
     OR btrim(NEW.direccion_entrega) = ''
     OR lower(btrim(NEW.direccion_entrega)) IN ('direccion no especificada', 'dirección no especificada', 'n/d') THEN
    SELECT direccion_pedido_texto(p) INTO v_dir FROM pedidos p WHERE p.id = NEW.pedido_id;
    NEW.direccion_entrega := COALESCE(v_dir, NEW.direccion_entrega, 'Direccion no especificada');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_albaranes_completar_direccion ON albaranes;
CREATE TRIGGER trg_albaranes_completar_direccion
  BEFORE INSERT OR UPDATE OF direccion_entrega ON albaranes
  FOR EACH ROW EXECUTE FUNCTION albaranes_completar_direccion();

-- Corrección de los albaranes existentes (solo los que no están firmados)
UPDATE albaranes a
SET direccion_entrega = direccion_pedido_texto(p)
FROM pedidos p
WHERE p.id = a.pedido_id
  AND a.firma_cliente IS NULL
  AND (a.direccion_entrega IS NULL
       OR btrim(a.direccion_entrega) = ''
       OR lower(btrim(a.direccion_entrega)) IN ('direccion no especificada', 'dirección no especificada', 'n/d'))
  AND direccion_pedido_texto(p) IS NOT NULL;

-- Revisión: albaranes que siguen sin dirección (el pedido no tiene calle/ciudad: hay que completarlo a mano)
SELECT a.numero_albaran, a.tipo, a.fecha_entrega, p.numero_pedido, p.cliente_nombre
FROM albaranes a
LEFT JOIN pedidos p ON p.id = a.pedido_id
WHERE (a.es_subalbaran IS NULL OR a.es_subalbaran = false)
  AND (a.direccion_entrega IS NULL
       OR btrim(a.direccion_entrega) = ''
       OR lower(btrim(a.direccion_entrega)) IN ('direccion no especificada', 'dirección no especificada', 'n/d'))
ORDER BY a.fecha_entrega NULLS LAST;

-- Unificar artículos: varias referencias del mismo material pasan a ser UN artículo con cantidad,
-- y cada una sigue existiendo como unidad con su número (p. ej. 31 01).
-- Este script solo añade dos columnas y una función: no unifica nada por sí mismo.
-- Ejecutar una vez en el SQL Editor de Supabase.

ALTER TABLE articulos ADD COLUMN IF NOT EXISTS unificado_en UUID REFERENCES articulos(id);
ALTER TABLE articulos ADD COLUMN IF NOT EXISTS unificado_datos JSONB; -- copia de la ficha antes de unificar

-- p_unidades: [{"articulo_id": uuid, "entidad_id": uuid|null, "codigo": text}]
-- Todo o nada: si algo falla, no cambia nada.
CREATE OR REPLACE FUNCTION unificar_articulos(p_destino UUID, p_nombre TEXT, p_codigo TEXT, p_unidades JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_ids UUID[];
  v_total INTEGER;
  v_disponibles INTEGER;
  t RECORD;
BEGIN
  SELECT array_agg(DISTINCT (u->>'articulo_id')::uuid) INTO v_ids FROM jsonb_array_elements(p_unidades) u;
  IF coalesce(array_length(v_ids, 1), 0) < 2 OR NOT p_destino = ANY (v_ids) THEN
    RAISE EXCEPTION 'UNIFICAR: elige al menos dos artículos';
  END IF;
  IF btrim(coalesce(p_nombre, '')) = '' OR btrim(coalesce(p_codigo, '')) = '' THEN
    RAISE EXCEPTION 'UNIFICAR: faltan el nombre o la referencia del conjunto';
  END IF;

  PERFORM 1 FROM articulos WHERE id = ANY (v_ids) ORDER BY id FOR UPDATE;
  IF (SELECT count(*) FROM articulos WHERE id = ANY (v_ids) AND unificado_en IS NULL) <> array_length(v_ids, 1) THEN
    RAISE EXCEPTION 'UNIFICAR: algún artículo ya no existe o ya está unificado. Vuelve a abrir la ventana';
  END IF;

  CREATE TEMP TABLE _unidades ON COMMIT DROP AS
    SELECT (u->>'articulo_id')::uuid AS articulo_id, (u->>'entidad_id')::uuid AS entidad_id, btrim(u->>'codigo') AS codigo
    FROM jsonb_array_elements(p_unidades) u;

  IF EXISTS (SELECT 1 FROM _unidades WHERE coalesce(codigo, '') = '')
     OR (SELECT count(DISTINCT codigo) FROM _unidades) <> (SELECT count(*) FROM _unidades) THEN
    RAISE EXCEPTION 'UNIFICAR: hay números de unidad vacíos o repetidos';
  END IF;

  -- Las unidades recibidas deben ser exactamente las que hay ahora mismo
  IF EXISTS (
    SELECT id, articulo_id FROM entidades_articulos WHERE articulo_id = ANY (v_ids)
    EXCEPT SELECT entidad_id, articulo_id FROM _unidades
  ) OR EXISTS (
    SELECT entidad_id, articulo_id FROM _unidades WHERE entidad_id IS NOT NULL
    EXCEPT SELECT id, articulo_id FROM entidades_articulos
  ) OR EXISTS (
    SELECT 1 FROM articulos a WHERE a.id = ANY (v_ids) AND (SELECT count(*) FROM _unidades u WHERE u.articulo_id = a.id AND u.entidad_id IS NULL)
      <> greatest(0, coalesce(a.stock_total, a.cantidad_total, 0)
         - (SELECT count(*) FROM entidades_articulos e WHERE e.articulo_id = a.id AND coalesce(e.estado, '') NOT IN ('vendido', 'baja')))
  ) THEN
    RAISE EXCEPTION 'UNIFICAR: las unidades han cambiado mientras tanto. Vuelve a abrir la ventana';
  END IF;

  SELECT coalesce(sum(coalesce(stock_disponible, 0)), 0) INTO v_disponibles FROM articulos WHERE id = ANY (v_ids);

  UPDATE articulos a SET unificado_datos = coalesce(a.unificado_datos, to_jsonb(a) - 'unificado_datos' - 'unificado_en') WHERE a.id = ANY (v_ids);

  -- 1. Cada artículo pasa a ser una unidad, con su número y el rastro de lo que era
  UPDATE entidades_articulos e SET codigo_unico = 'tmp-' || e.id
    FROM _unidades u WHERE u.entidad_id = e.id AND u.codigo <> e.codigo_unico;
  UPDATE entidades_articulos e
    SET codigo_unico = u.codigo, articulo_id = p_destino,
        notas = concat_ws(E'\n', nullif(e.notas, ''), 'Antes: ' || concat_ws(' · ', a.codigo, a.nombre))
    FROM _unidades u JOIN articulos a ON a.id = u.articulo_id
    WHERE u.entidad_id = e.id;
  INSERT INTO entidades_articulos (articulo_id, codigo_unico, estado, notas)
    SELECT p_destino, u.codigo, 'disponible', 'Antes: ' || concat_ws(' · ', a.codigo, a.nombre)
    FROM _unidades u JOIN articulos a ON a.id = u.articulo_id
    WHERE u.entidad_id IS NULL;

  -- 2. Reservas, pedidos, facturas, historial… apuntan al conjunto, conservando la referencia y el nombre originales
  FOR t IN
    SELECT c.oid::regclass AS tabla,
           EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = c.oid AND x.attname = 'articulo_codigo' AND NOT x.attisdropped) AS con_codigo,
           EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = c.oid AND x.attname = 'articulo_nombre' AND NOT x.attisdropped) AS con_nombre
    FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND a.attname = 'articulo_id' AND a.atttypid = 'uuid'::regtype AND NOT a.attisdropped
      AND c.relname <> 'entidades_articulos'
  LOOP
    IF t.con_codigo THEN
      EXECUTE format('UPDATE %s x SET articulo_codigo = a.codigo FROM articulos a WHERE a.id = x.articulo_id AND x.articulo_id = ANY ($1) AND coalesce(x.articulo_codigo, '''') = ''''', t.tabla) USING v_ids;
    END IF;
    IF t.con_nombre THEN
      EXECUTE format('UPDATE %s x SET articulo_nombre = a.nombre FROM articulos a WHERE a.id = x.articulo_id AND x.articulo_id = ANY ($1) AND coalesce(x.articulo_nombre, '''') = ''''', t.tabla) USING v_ids;
    END IF;
    EXECUTE format('UPDATE %s SET articulo_id = $1 WHERE articulo_id = ANY ($2) AND articulo_id <> $1', t.tabla) USING p_destino, v_ids;
  END LOOP;

  -- 3. Las fichas antiguas quedan guardadas pero fuera de uso; el conjunto suma todas las unidades
  SELECT count(*) INTO v_total FROM entidades_articulos WHERE articulo_id = p_destino AND coalesce(estado, '') NOT IN ('vendido', 'baja');
  UPDATE articulos SET unificado_en = p_destino, activo = false, stock_total = 0, stock_disponible = 0, cantidad_total = 0
    WHERE id = ANY (v_ids) AND id <> p_destino;
  UPDATE articulos SET nombre = btrim(p_nombre), codigo = btrim(p_codigo), activo = true,
      stock_total = v_total, cantidad_total = v_total, stock_disponible = least(v_total, v_disponibles)
    WHERE id = p_destino;
  RETURN v_total;
END;
$$;

-- Solo el servidor puede llamarla
REVOKE ALL ON FUNCTION unificar_articulos(UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION unificar_articulos(UUID, TEXT, TEXT, JSONB) TO service_role;

NOTIFY pgrst, 'reload schema';

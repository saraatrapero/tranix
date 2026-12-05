-- =====================================================================
-- 56 - ENDURECER SEGURIDAD (RLS)  ·  idempotente, ejecutar en SQL Editor
-- =====================================================================
-- Contexto: la app accede a los datos desde el servidor con la clave de
-- servicio (service_role), que SIEMPRE se salta RLS. La clave pública
-- (anon) viaja en el navegador, así que NO debe poder leer ni escribir.
--
-- Qué hace:
--  1. Activa RLS en TODAS las tablas del esquema public.
--  2. Elimina las políticas abiertas (USING true / WITH CHECK true) que
--     dan acceso total a anon/authenticated.
--  3. Unifica el duplicado categorias / categorias_articulos (solo informa).
--  4. Deja un informe final de tablas y políticas restantes.
--
-- IMPORTANTE: haz un backup antes (Supabase > Database > Backups, o /api/backup).
-- Requiere desplegar antes el cambio de lib/supabase/server.ts (las acciones
-- de servidor pasan a usar la clave de servicio) y que SUPABASE_SERVICE_ROLE_KEY
-- esté definida en Vercel.
-- =====================================================================

-- 1) RLS activado en todas las tablas de public
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);
  END LOOP;
END $$;

-- 2) Borrar políticas abiertas (acceso total sin condición real)
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        btrim(coalesce(qual, '')) IN ('true', '(true)')
        OR btrim(coalesce(with_check, '')) IN ('true', '(true)')
      )
      AND NOT (roles = '{service_role}')   -- las de service_role son inocuas
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
    RAISE NOTICE 'Política abierta eliminada: %.% -> %', p.schemaname, p.tablename, p.policyname;
  END LOOP;
END $$;

-- 3) Vistas: que respeten los permisos de quien consulta (Postgres 15+)
DO $$
DECLARE v record;
BEGIN
  FOR v IN
    SELECT c.relname FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    BEGIN
      EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v.relname);
    EXCEPTION WHEN others THEN
      RAISE NOTICE 'No se pudo ajustar la vista %: %', v.relname, SQLERRM;
    END;
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', v.relname);
  END LOOP;
END $$;

-- 4) Informe: filas por tabla duplicada (decide cuál conservar)
SELECT 'categorias' AS tabla, count(*) AS filas FROM public.categorias
UNION ALL
SELECT 'categorias_articulos', count(*) FROM public.categorias_articulos;

-- 5) Informe: tablas sin ninguna política (solo accesibles vía service_role = OK)
SELECT c.relname AS tabla,
       c.relrowsecurity AS rls_activo,
       (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname) AS politicas
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

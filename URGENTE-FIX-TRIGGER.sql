-- ⚠️ SQL DE EMERGENCIA - Ejecutar AHORA
-- Este SQL desactiva temporalmente el trigger problemático

-- 1. DESACTIVAR el trigger que causa duplicados
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 2. ARREGLAR la función con manejo de conflictos
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  -- Usar INSERT ... ON CONFLICT para evitar errores de clave duplicada
  INSERT INTO public.profiles (id, full_name, role, email)
  VALUES (
    new.id, 
    COALESCE(new.raw_user_meta_data->>'full_name', new.email), 
    'standard',
    new.email
  )
  ON CONFLICT (id) DO UPDATE
  SET 
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    updated_at = NOW();
  
  RETURN new;
END;
$$;

-- 3. REACTIVAR el trigger con la función arreglada
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ✅ Ahora el trigger NO fallará si el perfil ya existe

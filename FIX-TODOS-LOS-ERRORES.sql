# 🔧 SQL Completo para Arreglar TODOS los Errores

## Ejecuta este SQL en Supabase Dashboard

Ve a: **https://supabase.com/dashboard/project/xutpyngsbxsauhyprxtn/editor**

Copia y pega TODOS estos comandos en orden:

\`\`\`sql
-- ============================================
-- 1. ARREGLAR TABLA ARTICULOS
-- ============================================

-- Campo categoria como string (sin necesidad de tabla categorias)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);

-- Campo cantidad_total (requerido para stock)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS cantidad_total INTEGER DEFAULT 1;

-- Campo precio_por_dia (requerido para alquiler)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS precio_por_dia DECIMAL(10,2) DEFAULT 0;

-- Campo tipo_precio (opcional pero recomendado)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS tipo_precio VARCHAR(50) DEFAULT 'dia';

-- Si tienes articulos existentes sin cantidad_total, actualizar:
UPDATE articulos 
SET cantidad_total = 1 
WHERE cantidad_total IS NULL;

-- Hacer NOT NULL después de actualizar
ALTER TABLE articulos 
ALTER COLUMN cantidad_total SET NOT NULL;


-- ============================================
-- 2. ARREGLAR TRIGGER DE PROFILES (evitar duplicados)
-- ============================================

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

-- Recrear el trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ============================================
-- 3. VERIFICAR QUE TODO FUNCIONA
-- ============================================

-- Ver columnas de articulos
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'articulos' 
AND column_name IN ('categoria', 'cantidad_total', 'precio_por_dia', 'tipo_precio', 'imagen_url')
ORDER BY ordinal_position;

-- Ver si el trigger está activo
SELECT 
  trigger_name, 
  event_manipulation, 
  action_statement 
FROM information_schema.triggers 
WHERE trigger_name = 'on_auth_user_created';
\`\`\`

## ✅ Resultado esperado

Después de ejecutar el SQL, deberías ver:

### Verificación 1 (articulos):
\`\`\`
categoria       | character varying | YES
cantidad_total  | integer           | NO
precio_por_dia  | numeric           | YES
tipo_precio     | character varying | YES
imagen_url      | text              | YES
\`\`\`

### Verificación 2 (trigger):
\`\`\`
on_auth_user_created | INSERT | EXECUTE FUNCTION handle_new_user()
\`\`\`

## 🎉 Problemas resueltos

- ✅ **PGRST204** (cantidad_total no existe) → ARREGLADO (SQL)
- ✅ **Error 409** (duplicate key profiles) → ARREGLADO (SQL + trigger mejorado)
- ✅ **Error 422** (email_exists al crear usuarios) → ARREGLADO (código mejorado)
- ✅ **Imagen se pierde** al editar → ARREGLADO (código ya actualizado)
- ✅ **Dirección no busca** mientras escribes → ARREGLADO (componente actualizado)

## 📋 Después del SQL

1. **Refresca la página** de admin usuarios
2. **Edita un artículo** sin subir imagen → debe conservar la existente
3. **Crea un cliente** → verás autocompletado al escribir dirección
4. **Crea/edita artículos** → funcionará sin errores PGRST204
5. **Crea usuarios** → si el email existe, verás mensaje claro (no error genérico)

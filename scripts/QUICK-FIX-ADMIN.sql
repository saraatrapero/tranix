-- DIAGNÓSTICO Y FIX RÁPIDO PARA ROL ADMIN
-- Ejecuta este SQL completo en el SQL Editor de Supabase

-- 1. Ver todos los usuarios actuales y sus roles
SELECT 
  u.id,
  u.email,
  u.created_at as usuario_creado,
  p.id as profile_id,
  p.role as rol_actual,
  p.full_name,
  p.created_at as perfil_creado
FROM auth.users u
LEFT JOIN profiles p ON p.id = u.id
ORDER BY u.created_at DESC;

-- 2. Si no existe ningún perfil, créalo con rol admin
-- (Reemplaza 'TU_EMAIL@ejemplo.com' con tu email real)
INSERT INTO profiles (id, role, full_name)
SELECT 
  id, 
  'admin', 
  COALESCE(raw_user_meta_data->>'full_name', email)
FROM auth.users 
WHERE email = 'admin@empresa.com'
ON CONFLICT (id) DO UPDATE 
SET role = 'admin';

-- 3. ALTERNATIVA: Si tienes un solo usuario, hacerlo admin directamente
-- Descomenta las siguientes líneas si prefieres esta opción:
/*
UPDATE profiles 
SET role = 'admin' 
WHERE id = (SELECT id FROM auth.users ORDER BY created_at LIMIT 1);
*/

-- 4. Verificar el resultado
SELECT 
  u.email,
  p.role,
  p.full_name
FROM auth.users u
JOIN profiles p ON p.id = u.id
WHERE u.email = 'admin@empresa.com';

-- 5. Si aún no funciona, forzar creación/actualización para TODOS los usuarios
-- (úsalo solo si tienes pocos usuarios)
/*
INSERT INTO profiles (id, role, full_name)
SELECT 
  u.id,
  CASE 
    WHEN u.email ILIKE '%admin%' THEN 'admin'
    ELSE 'user'
  END as role,
  COALESCE(u.raw_user_meta_data->>'full_name', u.email) as full_name
FROM auth.users u
ON CONFLICT (id) 
DO UPDATE SET 
  role = EXCLUDED.role,
  updated_at = NOW();
*/

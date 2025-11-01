-- Script para establecer el rol de admin a un usuario existente
-- Ejecuta esto en el SQL Editor de Supabase

-- Opción 1: Si conoces tu email, actualiza directamente
UPDATE profiles 
SET role = 'admin' 
WHERE id = (
  SELECT id 
  FROM auth.users 
  WHERE email = 'admin@empresa.com'
);

-- Opción 2: Ver todos los usuarios y sus roles actuales
SELECT 
  p.id,
  u.email,
  p.full_name,
  p.role,
  p.created_at
FROM profiles p
LEFT JOIN auth.users u ON u.id = p.id
ORDER BY p.created_at DESC;

-- Opción 3: Si solo hay un usuario, hacerlo admin
-- UPDATE profiles SET role = 'admin' WHERE id = (SELECT id FROM profiles LIMIT 1);

-- Verificar el cambio
SELECT 
  u.email,
  p.role 
FROM profiles p
JOIN auth.users u ON u.id = p.id
WHERE u.email = 'admin@empresa.com';

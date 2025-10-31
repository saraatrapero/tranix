-- Asignar contraseña a usuario específico
-- Este script establece una contraseña temporal para usuarios sin contraseña

-- OPCIÓN 1: Asignar contraseña "admin123" a jtrapero (ambas variantes de email)
-- Hash bcrypt de "admin123"
UPDATE profiles 
SET password_hash = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'
WHERE email IN ('jtrapero@hotmail.com', 'jtrapero@hotmail.es');

-- OPCIÓN 2: Listar todos los usuarios sin contraseña
SELECT id, email, nombre, apellidos, perfil, role
FROM profiles
WHERE password_hash IS NULL;

-- OPCIÓN 3: Asignar contraseña "admin123" a TODOS los usuarios sin contraseña
-- Descomenta las siguientes líneas si quieres aplicar a todos:
-- UPDATE profiles 
-- SET password_hash = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'
-- WHERE password_hash IS NULL;

-- Verificar que se aplicó correctamente
SELECT email, 
       CASE 
         WHEN password_hash IS NOT NULL THEN 'Tiene contraseña'
         ELSE 'Sin contraseña'
       END as estado
FROM profiles
WHERE email IN ('jtrapero@hotmail.com', 'jtrapero@hotmail.es');


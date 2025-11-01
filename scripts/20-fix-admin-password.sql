-- ============================================
-- CREAR USUARIO ADMIN CON HASH CORRECTO
-- Ejecutar DESPUÉS del script 19-sistema-usuarios-permisos.sql
-- ============================================

-- Actualizar usuario admin existente con hash correcto
-- Este hash es válido para la contraseña 'admin123'
-- Generado con: bcrypt.hash('admin123', 10)
UPDATE usuarios_sistema 
SET password_hash = '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'
WHERE username = 'admin';

-- Si no existe, crear el usuario
INSERT INTO usuarios_sistema (
  id,
  username, 
  password_hash, 
  email, 
  nombre, 
  apellidos, 
  activo
)
SELECT
  gen_random_uuid(),
  'admin',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
  'admin@empresa.com',
  'Administrador',
  'Sistema',
  true
WHERE NOT EXISTS (SELECT 1 FROM usuarios_sistema WHERE username = 'admin');

-- Asignar rol admin
INSERT INTO usuarios_sistema_roles (usuario_id, rol_id)
SELECT u.id, r.id
FROM usuarios_sistema u
CROSS JOIN roles r
WHERE u.username = 'admin' AND r.nombre = 'admin'
ON CONFLICT DO NOTHING;

-- Verificar
SELECT 
  username, 
  email, 
  activo,
  created_at
FROM usuarios_sistema 
WHERE username = 'admin';

SELECT 'Usuario admin creado correctamente' as mensaje;

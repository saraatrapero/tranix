-- ============================================
-- CREAR USUARIO ADMIN CON HASH CORRECTO
-- Ejecutar DESPUÉS del script 19-sistema-usuarios-permisos.sql
-- ============================================

-- Eliminar usuario admin si existe
DELETE FROM usuarios_sistema WHERE username = 'admin';

-- Insertar con hash bcrypt válido de 'admin123'
-- Este hash fue generado con bcrypt.hash('admin123', 10)
INSERT INTO usuarios_sistema (
  id,
  username, 
  password_hash, 
  email, 
  nombre, 
  apellidos, 
  activo
)
VALUES (
  gen_random_uuid(),
  'admin',
  '$2a$10$8K1p/VkVt0qLTp2TqCcyreZKkF3rZJZXTqFjzYh9xYZvxL0Z9ZxKy',
  'admin@empresa.com',
  'Administrador',
  'Sistema',
  true
);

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

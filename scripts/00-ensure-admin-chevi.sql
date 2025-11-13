-- scripts/00-ensure-admin-chevi.sql
-- Script idempotente para crear/actualizar usuarios de desarrollo: 'admin' y 'chevi'
-- Ejecutar en Supabase SQL Editor como superusuario (o con SERVICE_ROLE key si usas API).
-- Genera contraseñas con crypt() y gen_salt('bf', 10) (bcrypt via pgcrypto).

-- 1) Asegurar extensión para gen_random_uuid y crypt
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2) Upsert usuario 'admin' con contraseña 'admin123' (cámbiala tras el primer login)
INSERT INTO usuarios_sistema (id, username, email, password_hash, nombre, apellidos, activo, created_at, updated_at)
VALUES (
  gen_random_uuid(),
  'admin',
  'admin@empresa.com',
  crypt('admin123', gen_salt('bf', 10)),
  'Administrador',
  'Sistema',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (username) DO UPDATE
  SET password_hash = EXCLUDED.password_hash,
      email = EXCLUDED.email,
      updated_at = NOW();

-- 3) Upsert usuario 'chevi' con contraseña 'chevi123'
INSERT INTO usuarios_sistema (id, username, email, password_hash, nombre, apellidos, activo, created_at, updated_at)
VALUES (
  gen_random_uuid(),
  'chevi',
  'chevi@example.com',
  crypt('chevi123', gen_salt('bf', 10)),
  'Chevi',
  '',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (username) DO UPDATE
  SET password_hash = EXCLUDED.password_hash,
      email = EXCLUDED.email,
      updated_at = NOW();

-- 4) Confirmación: devuelve los usuarios afectados
SELECT username, email, activo, created_at, updated_at
FROM usuarios_sistema
WHERE username IN ('admin','chevi');

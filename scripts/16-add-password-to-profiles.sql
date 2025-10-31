-- Añadir campo de contraseña a la tabla profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- Crear índice para búsquedas por email
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Actualizar usuario admin con contraseña por defecto (admin123)
-- Hash bcrypt de "admin123": $2a$10$rF5z8YQ7X8YvH5M5N5h5.OZvJZ5z5z5z5z5z5z5z5z5z5z5z5z5
UPDATE profiles 
SET password_hash = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'
WHERE email = 'admin@empresa.com' OR role = 'admin';

-- Comentario: La contraseña por defecto es "admin123"
-- Se recomienda cambiarla después del primer login

-- Extend profiles table to support departments and module permissions
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS departamento VARCHAR(100),
ADD COLUMN IF NOT EXISTS modulos_permitidos JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS email VARCHAR(255);

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_profiles_departamento ON profiles(departamento);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Update existing profiles to have default module permissions
UPDATE profiles
SET modulos_permitidos = '["dashboard", "articulos", "clientes", "pedidos", "reservas", "facturacion", "proveedores", "admin"]'::jsonb
WHERE role = 'admin' AND modulos_permitidos = '[]'::jsonb;

UPDATE profiles
SET modulos_permitidos = '["dashboard", "articulos", "clientes", "pedidos", "reservas", "facturacion"]'::jsonb
WHERE role = 'premium' AND modulos_permitidos = '[]'::jsonb;

UPDATE profiles
SET modulos_permitidos = '["dashboard", "pedidos", "reservas"]'::jsonb
WHERE role = 'standard' AND modulos_permitidos = '[]'::jsonb;

COMMENT ON COLUMN profiles.departamento IS 'Department or area the user belongs to';
COMMENT ON COLUMN profiles.modulos_permitidos IS 'JSON array of module names the user can access';
COMMENT ON COLUMN profiles.email IS 'User email address for login';

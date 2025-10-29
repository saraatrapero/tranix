-- Script para verificar y corregir el esquema de la tabla usuarios
-- La tabla debe tener las columnas correctas según el esquema esperado

-- Primero, verifica qué columnas existen actualmente:
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'usuarios' ORDER BY ordinal_position;

-- Si la tabla tiene 'apellidos' (plural) y necesitas 'apellido' (singular), no hagas nada
-- El código ya está ajustado para usar 'apellidos' y 'nif'

-- Si no existe la columna 'apellidos', añádela:
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'usuarios' AND column_name = 'apellidos'
  ) THEN
    ALTER TABLE usuarios ADD COLUMN apellidos VARCHAR(100);
  END IF;
END $$;

-- Si no existe la columna 'nif', añádela:
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'usuarios' AND column_name = 'nif'
  ) THEN
    ALTER TABLE usuarios ADD COLUMN nif VARCHAR(50);
  END IF;
END $$;

-- Si tienes 'apellido' (singular) y quieres mantener compatibilidad, copia los datos:
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'usuarios' AND column_name = 'apellido'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'usuarios' AND column_name = 'apellidos'
  ) THEN
    UPDATE usuarios SET apellidos = apellido WHERE apellidos IS NULL OR apellidos = '';
  END IF;
END $$;

-- Si tienes 'id_fiscal' y quieres mantener compatibilidad con 'nif':
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'usuarios' AND column_name = 'id_fiscal'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'usuarios' AND column_name = 'nif'
  ) THEN
    UPDATE usuarios SET nif = id_fiscal WHERE nif IS NULL OR nif = '';
  END IF;
END $$;

-- Verifica el resultado:
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'usuarios' 
  AND column_name IN ('nombre', 'apellido', 'apellidos', 'nif', 'id_fiscal', 'email', 'telefono')
ORDER BY column_name;

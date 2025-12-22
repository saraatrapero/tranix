-- Script para añadir el módulo de Contabilidad a los permisos del sistema
-- Ejecutar después de 50-create-contabilidad-verifactu.sql

-- Añadir módulo de contabilidad a la tabla de módulos si existe
DO $$
BEGIN
  -- Verificar si existe la tabla modulos_permisos
  IF EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'modulos_permisos'
  ) THEN
    -- Insertar módulo contabilidad si no existe
    INSERT INTO modulos_permisos (nombre, descripcion, activo)
    VALUES ('contabilidad', 'Módulo de Contabilidad y Verifactu', true)
    ON CONFLICT (nombre) DO NOTHING;
    
    RAISE NOTICE 'Módulo contabilidad añadido a modulos_permisos';
  END IF;

  -- Verificar si existe la tabla modulos
  IF EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'modulos'
  ) THEN
    -- Insertar módulo contabilidad si no existe
    INSERT INTO modulos (nombre, descripcion, activo)
    VALUES ('contabilidad', 'Módulo de Contabilidad y Verifactu', true)
    ON CONFLICT (nombre) DO NOTHING;
    
    RAISE NOTICE 'Módulo contabilidad añadido a modulos';
  END IF;
END $$;

-- Dar permisos de contabilidad a todos los usuarios admin existentes
DO $$
DECLARE
  admin_id uuid;
BEGIN
  -- Verificar si existe la tabla permisos_usuario
  IF EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'permisos_usuario'
  ) THEN
    -- Buscar usuarios admin
    FOR admin_id IN 
      SELECT id FROM profiles WHERE rol = 'admin'
    LOOP
      -- Insertar permisos para contabilidad
      INSERT INTO permisos_usuario (usuario_id, modulo, puede_ver, puede_editar, puede_crear, puede_eliminar)
      VALUES (admin_id, 'contabilidad', true, true, true, true)
      ON CONFLICT (usuario_id, modulo) DO UPDATE SET
        puede_ver = true,
        puede_editar = true,
        puede_crear = true,
        puede_eliminar = true;
    END LOOP;
    
    RAISE NOTICE 'Permisos de contabilidad asignados a usuarios admin';
  END IF;
END $$;

-- Mensaje de confirmación
DO $$
BEGIN
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'Script de permisos de Contabilidad completado';
  RAISE NOTICE 'Recuerda ejecutar primero:';
  RAISE NOTICE '  - 50-create-contabilidad-verifactu.sql';
  RAISE NOTICE '===========================================';
END $$;

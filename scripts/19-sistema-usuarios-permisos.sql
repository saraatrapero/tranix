-- ============================================
-- SISTEMA DE CONTROL DE ACCESO Y PERMISOS
-- Script para gestión completa de usuarios y permisos
-- ============================================

-- PASO 1: CREAR TABLA DE USUARIOS DEL SISTEMA (empleados/admin)
-- Esta tabla es para quienes ACCEDEN al sistema
DROP TABLE IF EXISTS usuarios_sistema CASCADE;
CREATE TABLE usuarios_sistema (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL, -- bcrypt hash
  email VARCHAR(255) UNIQUE NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  telefono VARCHAR(20),
  activo BOOLEAN DEFAULT true,
  ultimo_acceso TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- PASO 2: TABLA DE ROLES
DROP TABLE IF EXISTS roles CASCADE;
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre VARCHAR(50) UNIQUE NOT NULL, -- admin, conductor, almacenero, contable, etc.
  descripcion TEXT,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- PASO 3: ASIGNACIÓN DE ROLES A USUARIOS (muchos a muchos)
DROP TABLE IF EXISTS usuarios_sistema_roles CASCADE;
CREATE TABLE usuarios_sistema_roles (
  usuario_id UUID REFERENCES usuarios_sistema(id) ON DELETE CASCADE,
  rol_id UUID REFERENCES roles(id) ON DELETE CASCADE,
  asignado_en TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (usuario_id, rol_id)
);

-- PASO 4: MÓDULOS DEL SISTEMA
DROP TABLE IF EXISTS modulos CASCADE;
CREATE TABLE modulos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre VARCHAR(50) UNIQUE NOT NULL, -- facturacion, pedidos, inventario, clientes, etc.
  nombre_display VARCHAR(100) NOT NULL, -- "Facturación", "Gestión de Pedidos"
  ruta VARCHAR(100) NOT NULL, -- /facturacion, /pedidos
  icono VARCHAR(50), -- nombre del icono (lucide-react)
  orden INTEGER DEFAULT 0,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- PASO 5: PERMISOS DE ROLES SOBRE MÓDULOS
DROP TABLE IF EXISTS permisos_modulos CASCADE;
CREATE TABLE permisos_modulos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  rol_id UUID REFERENCES roles(id) ON DELETE CASCADE,
  modulo_id UUID REFERENCES modulos(id) ON DELETE CASCADE,
  puede_ver BOOLEAN DEFAULT false,
  puede_crear BOOLEAN DEFAULT false,
  puede_editar BOOLEAN DEFAULT false,
  puede_eliminar BOOLEAN DEFAULT false,
  solo_asignados BOOLEAN DEFAULT false, -- Si true, solo ve registros asignados a él
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(rol_id, modulo_id)
);

-- PASO 6: RENOMBRAR TABLA USUARIOS ACTUAL A CLIENTES (SI EXISTE)
-- Los clientes NO acceden al sistema, solo son datos de negocio
-- Primero verificar si usuarios existe, si no, crear clientes desde cero
DO $$
BEGIN
  -- Si existe tabla 'usuarios' (tabla real o particionada), renombrarla a 'clientes'
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'usuarios' AND c.relkind IN ('r','p')
  ) THEN
    DROP TABLE IF EXISTS clientes CASCADE;
    ALTER TABLE usuarios RENAME TO clientes;

    -- Ajustar columnas de la nueva tabla 'clientes'
    -- Solo ejecutar DROP si 'clientes' es realmente una tabla en el schema actual
    IF EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE c.relname = 'clientes' AND n.nspname = current_schema() AND c.relkind IN ('r','p')
    ) THEN
      ALTER TABLE clientes DROP COLUMN IF EXISTS rol;
    ELSE
      RAISE NOTICE 'Omito DROP COLUMN rol porque ''clientes'' no es una tabla en el schema actual';
    END IF;
    ALTER TABLE clientes ADD COLUMN IF NOT EXISTS nif VARCHAR(50);
    ALTER TABLE clientes ADD COLUMN IF NOT EXISTS observaciones TEXT;

  -- Si no existe 'usuarios' pero existe una tabla 'clientes', ajustar columnas
  ELSIF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'clientes' AND c.relkind IN ('r','p')
  ) THEN
    -- Solo ejecutar DROP si 'clientes' es realmente una tabla en the schema current
    IF EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE c.relname = 'clientes' AND n.nspname = current_schema() AND c.relkind IN ('r','p')
    ) THEN
      ALTER TABLE clientes DROP COLUMN IF EXISTS rol;
    ELSE
      RAISE NOTICE 'Omito DROP COLUMN rol porque ''clientes'' no es una tabla en el schema actual';
    END IF;
    ALTER TABLE clientes ADD COLUMN IF NOT EXISTS nif VARCHAR(50);
    ALTER TABLE clientes ADD COLUMN IF NOT EXISTS observaciones TEXT;

  -- Si 'clientes' existe pero es una VIEW, no intentamos ALTER TABLE para evitar errores
  ELSIF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE c.relname = 'clientes' AND c.relkind = 'v'
  ) THEN
    RAISE NOTICE 'Objeto ''clientes'' es una VIEW; omito cambios de esquema para evitar ALTER TABLE en view';

  -- Si no existe ninguna, crear tabla clientes desde cero
  ELSE
    CREATE TABLE clientes (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      nombre VARCHAR(255) NOT NULL,
      empresa VARCHAR(255),
      email VARCHAR(255),
      telefono VARCHAR(50),
      nif VARCHAR(50),
      calle VARCHAR(255),
      ciudad VARCHAR(100),
      codigo_postal VARCHAR(20),
      observaciones TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  END IF;
END $$;

-- PASO 7: INSERTAR ROLES POR DEFECTO
INSERT INTO roles (nombre, descripcion, activo) VALUES
  ('admin', 'Administrador del sistema - Acceso total', true),
  ('conductor', 'Conductor - Solo ve albaranes asignados', true),
  ('almacenero', 'Gestión de inventario y artículos', true),
  ('contable', 'Facturación y finanzas', true),
  ('comercial', 'Gestión de clientes y pedidos', true)
ON CONFLICT (nombre) DO NOTHING;

-- PASO 8: INSERTAR MÓDULOS DEL SISTEMA
INSERT INTO modulos (nombre, nombre_display, ruta, icono, orden, activo) VALUES
  ('dashboard', 'Dashboard', '/', 'LayoutDashboard', 1, true),
  ('facturacion', 'Facturación', '/facturacion', 'FileText', 2, true),
  ('pedidos', 'Pedidos', '/pedidos', 'ShoppingCart', 3, true),
  ('reservas', 'Reservas', '/reservas', 'Calendar', 4, true),
  ('clientes', 'Clientes', '/clientes', 'Users', 5, true),
  ('articulos', 'Artículos', '/articulos', 'Package', 6, true),
  ('inventario', 'Inventario', '/inventario', 'Warehouse', 7, true),
  ('proveedores', 'Proveedores', '/proveedores', 'Truck', 8, true),
  ('informes', 'Informes', '/informes', 'BarChart', 9, true),
  ('configuracion', 'Configuración', '/configuracion', 'Settings', 10, true),
  ('admin_usuarios', 'Gestión de Usuarios', '/admin/usuarios', 'Shield', 11, true)
ON CONFLICT (nombre) DO NOTHING;

-- PASO 9: CONFIGURAR PERMISOS POR ROL

-- ADMIN: Acceso total a todo
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT r.id, m.id, true, true, true, true, false
FROM roles r
CROSS JOIN modulos m
WHERE r.nombre = 'admin'
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = true, puede_crear = true, puede_editar = true, puede_eliminar = true, solo_asignados = false;

-- CONDUCTOR: Solo facturación (albaranes) asignados a él
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT r.id, m.id, true, false, true, false, true
FROM roles r
CROSS JOIN modulos m
WHERE r.nombre = 'conductor' AND m.nombre IN ('dashboard', 'facturacion')
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = true, puede_crear = false, puede_editar = true, puede_eliminar = false, solo_asignados = true;

-- ALMACENERO: Inventario, artículos, proveedores
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT r.id, m.id, true, true, true, false, false
FROM roles r
CROSS JOIN modulos m
WHERE r.nombre = 'almacenero' AND m.nombre IN ('dashboard', 'articulos', 'inventario', 'proveedores')
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = true, puede_crear = true, puede_editar = true, puede_eliminar = false, solo_asignados = false;

-- CONTABLE: Facturación, pedidos, clientes (lectura), informes
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT r.id, m.id, 
  CASE WHEN m.nombre IN ('clientes', 'pedidos') THEN true ELSE true END,
  CASE WHEN m.nombre IN ('facturacion', 'informes') THEN true ELSE false END,
  CASE WHEN m.nombre IN ('facturacion') THEN true ELSE false END,
  false,
  false
FROM roles r
CROSS JOIN modulos m
WHERE r.nombre = 'contable' AND m.nombre IN ('dashboard', 'facturacion', 'pedidos', 'clientes', 'informes')
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = EXCLUDED.puede_ver, 
  puede_crear = EXCLUDED.puede_crear, 
  puede_editar = EXCLUDED.puede_editar;

-- COMERCIAL: Clientes, pedidos, reservas
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT r.id, m.id, true, true, true, false, false
FROM roles r
CROSS JOIN modulos m
WHERE r.nombre = 'comercial' AND m.nombre IN ('dashboard', 'clientes', 'pedidos', 'reservas', 'facturacion')
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = true, puede_crear = true, puede_editar = true, puede_eliminar = false;

-- PASO 10: CREAR USUARIO ADMIN POR DEFECTO
-- Password: admin123 (cambiar en producción)
-- IMPORTANTE: Después de ejecutar este script, ejecuta:
-- UPDATE usuarios_sistema SET password_hash = '$2a$10$rOZKqVlU7YXqvNzR6mYvH.pCJZ7hZxFqR1xN5k8NxGKq8nP8yQ7Hy' WHERE username = 'admin';
INSERT INTO usuarios_sistema (username, password_hash, email, nombre, apellidos, activo)
VALUES (
  'admin',
  'TEMP_HASH_PLEASE_UPDATE',
  'admin@empresa.com',
  'Administrador',
  'Sistema',
  true
)
ON CONFLICT (username) DO UPDATE SET
  email = EXCLUDED.email;

-- Asignar rol admin al usuario admin
INSERT INTO usuarios_sistema_roles (usuario_id, rol_id)
SELECT u.id, r.id
FROM usuarios_sistema u
CROSS JOIN roles r
WHERE u.username = 'admin' AND r.nombre = 'admin'
ON CONFLICT DO NOTHING;

-- PASO 11: ÍNDICES PARA PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_username ON usuarios_sistema(username);
CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_email ON usuarios_sistema(email);
CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_activo ON usuarios_sistema(activo);
CREATE INDEX IF NOT EXISTS idx_permisos_modulos_rol ON permisos_modulos(rol_id);
CREATE INDEX IF NOT EXISTS idx_permisos_modulos_modulo ON permisos_modulos(modulo_id);

-- PASO 12: HABILITAR RLS
ALTER TABLE usuarios_sistema ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuarios_sistema_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE modulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE permisos_modulos ENABLE ROW LEVEL SECURITY;

-- PASO 13: POLÍTICAS RLS (permitir todo desde service role)
CREATE POLICY "Service role full access usuarios_sistema" ON usuarios_sistema FOR ALL USING (true);
CREATE POLICY "Service role full access roles" ON roles FOR ALL USING (true);
CREATE POLICY "Service role full access usuarios_roles" ON usuarios_sistema_roles FOR ALL USING (true);
CREATE POLICY "Service role full access modulos" ON modulos FOR ALL USING (true);
CREATE POLICY "Service role full access permisos" ON permisos_modulos FOR ALL USING (true);

-- PASO 14: FUNCIÓN PARA VERIFICAR PERMISOS
CREATE OR REPLACE FUNCTION tiene_permiso(
  p_usuario_id UUID,
  p_modulo_nombre VARCHAR,
  p_tipo_permiso VARCHAR -- 'ver', 'crear', 'editar', 'eliminar'
)
RETURNS BOOLEAN AS $$
DECLARE
  v_tiene_permiso BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1
    FROM usuarios_sistema_roles usr
    JOIN permisos_modulos pm ON pm.rol_id = usr.rol_id
    JOIN modulos m ON m.id = pm.modulo_id
    WHERE usr.usuario_id = p_usuario_id
      AND m.nombre = p_modulo_nombre
      AND m.activo = true
      AND (
        (p_tipo_permiso = 'ver' AND pm.puede_ver = true) OR
        (p_tipo_permiso = 'crear' AND pm.puede_crear = true) OR
        (p_tipo_permiso = 'editar' AND pm.puede_editar = true) OR
        (p_tipo_permiso = 'eliminar' AND pm.puede_eliminar = true)
      )
  ) INTO v_tiene_permiso;
  
  RETURN v_tiene_permiso;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PASO 15: TRIGGER PARA ACTUALIZAR updated_at
CREATE OR REPLACE FUNCTION actualizar_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_usuarios_sistema_updated_at
  BEFORE UPDATE ON usuarios_sistema
  FOR EACH ROW
  EXECUTE FUNCTION actualizar_updated_at();

-- ============================================
-- FIN DEL SCRIPT
-- ============================================

-- Verificar instalación
SELECT 'Sistema de usuarios y permisos instalado correctamente' as mensaje;
SELECT COUNT(*) as total_roles FROM roles;
SELECT COUNT(*) as total_modulos FROM modulos;
SELECT COUNT(*) as total_permisos FROM permisos_modulos;

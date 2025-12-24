-- Script para configurar permisos de conductores
-- Los conductores solo deben ver el módulo de facturación con solo_asignados=true

-- 1. Verificar que existe el módulo facturación
INSERT INTO modulos (nombre, nombre_display, ruta, activo)
VALUES ('facturacion', 'Facturación', '/facturacion', true)
ON CONFLICT (nombre) DO NOTHING;

-- 2. Verificar que existe el módulo dashboard
INSERT INTO modulos (nombre, nombre_display, ruta, activo)
VALUES ('dashboard', 'Dashboard', '/', true)
ON CONFLICT (nombre) DO NOTHING;

-- 3. Verificar que existe el rol conductor
INSERT INTO roles (nombre, descripcion, activo)
VALUES ('conductor', 'Conductor - Solo ve albaranes asignados', true)
ON CONFLICT (nombre) DO NOTHING;

-- 4. Asignar permiso de facturación al rol conductor con solo_asignados=true
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT 
  r.id as rol_id,
  m.id as modulo_id,
  true as puede_ver,
  false as puede_crear,
  true as puede_editar,  -- Puede firmar albaranes
  false as puede_eliminar,
  true as solo_asignados -- IMPORTANTE: Solo ve sus propios albaranes
FROM roles r, modulos m
WHERE r.nombre = 'conductor' AND m.nombre = 'facturacion'
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = true,
  puede_crear = false,
  puede_editar = true,
  puede_eliminar = false,
  solo_asignados = true;

-- 5. Asignar permiso de dashboard al rol conductor
INSERT INTO permisos_modulos (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar, solo_asignados)
SELECT 
  r.id as rol_id,
  m.id as modulo_id,
  true as puede_ver,
  false as puede_crear,
  false as puede_editar,
  false as puede_eliminar,
  false as solo_asignados
FROM roles r, modulos m
WHERE r.nombre = 'conductor' AND m.nombre = 'dashboard'
ON CONFLICT (rol_id, modulo_id) DO UPDATE SET
  puede_ver = true;

-- 5. Verificar la configuración
SELECT 
  r.nombre as rol,
  m.nombre as modulo,
  pm.puede_ver,
  pm.puede_crear,
  pm.puede_editar,
  pm.puede_eliminar,
  pm.solo_asignados
FROM permisos_modulos pm
JOIN roles r ON r.id = pm.rol_id
JOIN modulos m ON m.id = pm.modulo_id
WHERE r.nombre = 'conductor'
ORDER BY m.nombre;

-- NOTA: Para que un conductor solo vea sus albaranes:
-- 1. El campo "solo_asignados" debe ser TRUE en permisos_modulos para el módulo facturacion
-- 2. El albarán debe tener el campo "responsable_entrega" con el ID del usuario conductor
-- 3. Al crear un albarán, asignar al conductor en el campo "responsable_entrega"

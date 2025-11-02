# Fix: Agregar columna CIF a tabla proveedores

## Problema
Error al crear proveedor: `Could not find the 'cif' column of 'proveedores' in the schema cache`

## Solución

La columna `cif` falta en la tabla `proveedores` de tu base de datos Supabase. 

### Opción 1: Ejecutar script de migración (RECOMENDADO)

1. Ve a tu proyecto de Supabase: https://supabase.com/dashboard
2. Ve a **SQL Editor**
3. Crea una nueva query y ejecuta:

```sql
-- Agregar columna CIF a la tabla proveedores
ALTER TABLE proveedores 
ADD COLUMN IF NOT EXISTS cif VARCHAR(20);

-- Comentario explicativo
COMMENT ON COLUMN proveedores.cif IS 'Código de Identificación Fiscal (CIF/NIF) del proveedor';
```

4. Click en **Run** para ejecutar

### Opción 2: Usar el script completo

Si prefieres recrear la tabla completa, ejecuta el script `scripts/04-create-proveedores.sql` que ya incluye el campo `cif`.

### Verificación

Después de ejecutar el script, puedes verificar que la columna existe:

```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'proveedores';
```

Deberías ver la columna `cif` listada.

## Archivos actualizados

- ✅ `scripts/19-add-cif-to-proveedores.sql` - Nuevo script de migración
- ✅ `scripts/00-setup-database.sql` - Actualizado para incluir `cif`
- ✅ Ya existía en `scripts/04-create-proveedores.sql`

## Después de ejecutar el script

Una vez ejecutado, la aplicación funcionará correctamente al crear/editar proveedores con el campo CIF.

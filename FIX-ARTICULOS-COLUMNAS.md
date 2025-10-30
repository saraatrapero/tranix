# 🔧 Instrucciones para arreglar errores PGRST204

## Problema
La aplicación falla con errores como:
\`\`\`
PGRST204: Could not find the 'cantidad_total' column of 'articulos'
\`\`\`

## Causa
La tabla `articulos` en Supabase NO tiene las columnas que el código necesita.

## ✅ Solución

### Opción 1: Ejecutar SQL desde Supabase Dashboard

1. Ve a tu proyecto Supabase: https://supabase.com/dashboard/project/xutpyngsbxsauhyprxtn
2. Haz clic en **SQL Editor** (menú izquierdo)
3. **Copia y pega** el siguiente SQL completo:

\`\`\`sql
-- Agregar campos faltantes a la tabla articulos

-- Campo categoria como string (sin necesidad de tabla categorias)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);

-- Campo cantidad_total (requerido para stock)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS cantidad_total INTEGER NOT NULL DEFAULT 1;

-- Campo precio_por_dia (requerido para alquiler)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS precio_por_dia DECIMAL(10,2) DEFAULT 0;

-- Campo tipo_precio (opcional pero recomendado)
ALTER TABLE articulos 
ADD COLUMN IF NOT EXISTS tipo_precio VARCHAR(50) DEFAULT 'dia';

-- Si ya tenías datos con categoria_id, migrarlos (OPCIONAL):
-- UPDATE articulos a
-- SET categoria = (SELECT nombre FROM categorias c WHERE c.id = a.categoria_id)
-- WHERE categoria_id IS NOT NULL AND categoria IS NULL;
\`\`\`

4. Haz clic en **RUN** (abajo derecha)
5. Deberías ver: `Success. No rows returned`

### Opción 2: Ejecutar desde terminal (si tienes psql)

\`\`\`bash
psql "postgresql://postgres.xutpyngsbxsauhyprxtn:tu-password@aws-0-eu-central-1.pooler.supabase.com:6543/postgres" -f scripts/13-add-categoria-string-to-articulos.sql
\`\`\`

## ✅ Verificar que funcionó

Ejecuta este SQL en Supabase para ver las columnas:

\`\`\`sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'articulos' 
ORDER BY ordinal_position;
\`\`\`

Deberías ver:
- `categoria` (character varying)
- `cantidad_total` (integer)
- `precio_por_dia` (numeric)
- `tipo_precio` (character varying)
- `imagen_url` (text)

## 🎉 Resultado esperado

Después de ejecutar el SQL:
- ✅ Puedes crear artículos sin error
- ✅ Puedes editar artículos sin perder la imagen
- ✅ La categoría se guarda como texto simple
- ✅ El stock funciona correctamente

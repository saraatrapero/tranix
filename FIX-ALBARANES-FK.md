# Solución al error PGRST200: FK albaranes → pedidos no encontrada

## El problema
PostgREST (la API REST de Supabase) no encuentra la relación de clave foránea entre `albaranes` y `pedidos`, aunque existe en el esquema SQL.

## Causa
- El caché de esquema de PostgREST está desactualizado
- O la FK no se creó correctamente al ejecutar `04-create-facturacion-tables.sql`

## Solución rápida (2 pasos)

### 1. Ejecutar el script de diagnóstico
En el **SQL Editor** de Supabase Dashboard, ejecuta:
\`\`\`sql
-- Contenido de scripts/11-fix-albaranes-pedidos-fk.sql
\`\`\`

Este script:
- Verifica que ambas tablas (`albaranes` y `pedidos`) existen
- Muestra las FK actuales
- Recrea la FK si falta o está rota

### 2. Recargar el schema cache
**Opción A: Desde Supabase Dashboard**
1. Ve a **Settings** → **API**
2. Busca el botón **"Reload schema"** o **"Restart API"**
3. Pulsa y espera ~10 segundos

**Opción B: Desde SQL (si tienes permisos)**
\`\`\`sql
NOTIFY pgrst, 'reload schema';
\`\`\`

**Opción C: Espera 5-10 minutos**
PostgREST recarga el caché automáticamente cada cierto tiempo.

## Verificación
Después de recargar el schema, prueba la consulta:
\`\`\`bash
curl "https://[tu-proyecto].supabase.co/rest/v1/albaranes?select=*,pedido:pedidos(*)&id=eq.[id-de-prueba]" \
  -H "apikey: [tu-anon-key]"
\`\`\`

Si devuelve datos (no error 400), la FK está reconocida.

## Orden de ejecución de scripts (recordatorio)
Si recreaste la base de datos desde cero, asegúrate de ejecutar en orden:
1. `05-update-schema-for-reservas.sql` (crea `pedidos`)
2. `04-create-facturacion-tables.sql` (crea `albaranes` con FK)
3. `11-fix-albaranes-pedidos-fk.sql` (este script, si hay problemas)

## Alternativa: embedding por columna explícita
Si el problema persiste, usa el nombre de la columna FK en vez del alias de tabla:
\`\`\`typescript
// En vez de:
.select("*, pedido:pedidos(*)")

// Usa:
.select("*, pedido:pedido_id(*)")
// PERO esto solo funciona si PostgREST encuentra la FK
\`\`\`

Nota: La sintaxis correcta para PostgREST es `pedido:pedidos(*)` cuando la FK apunta a `pedidos(id)`.

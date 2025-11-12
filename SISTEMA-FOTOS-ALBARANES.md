# Sistema de Fotos para Albaranes

## Descripción

Sistema de captura y almacenamiento temporal de fotos para albaranes (entrega/recogida). Las fotos se almacenan en Supabase Storage y se eliminan automáticamente después de 4 meses para optimizar el espacio.

## Características

- ✅ **Captura de fotos**: Desde móvil (cámara) o escritorio (subir archivo)
- ✅ **Almacenamiento temporal**: Las fotos se guardan durante 4 meses
- ✅ **Limpieza automática**: Cron job mensual elimina fotos antiguas
- ✅ **Validación**: Máximo 5MB por imagen, solo formatos de imagen
- ✅ **Preview**: Vista previa antes de subir
- ✅ **Gestión**: Posibilidad de eliminar foto manualmente

## Implementación

### 1. Base de datos (Script SQL)

Ejecutar `scripts/30-add-fotos-albaranes.sql` en Supabase SQL Editor:

\`\`\`sql
-- Añade columnas:
-- - foto_entrega: URL de la foto
-- - foto_fecha: Fecha de captura (para limpieza automática)

-- Función: limpiar_fotos_albaranes_antiguas()
-- Vista: fotos_albaranes_proximas_eliminar
\`\`\`

### 2. API Endpoints

#### Subir foto
\`\`\`
POST /api/albaranes/[id]/foto
Content-Type: multipart/form-data

Body: { photo: File }

Response: { success: true, url: string }
\`\`\`

#### Eliminar foto
\`\`\`
DELETE /api/albaranes/[id]/foto

Response: { success: true }
\`\`\`

### 3. Interfaz de usuario

La página de firma de albaranes (`/facturacion/albaran/firmar/[id]`) incluye:

- Botón "Tomar/Subir foto" con icono de cámara
- Input file con `capture="environment"` para abrir cámara en móviles
- Preview de la imagen antes de guardar
- Botón para eliminar foto seleccionada
- Indicación de que la foto se guarda por 4 meses

### 4. Cron Job (Vercel)

Configurado en `vercel.json`:

\`\`\`json
{
  "path": "/api/cron/limpiar-fotos-albaranes",
  "schedule": "0 3 1 * *"  // Cada día 1 del mes a las 03:00
}
\`\`\`

El cron:
1. Busca albaranes con fotos de más de 4 meses
2. Elimina las fotos del storage de Supabase
3. Limpia las referencias en la BD
4. Retorna cantidad de fotos eliminadas

### 5. Variables de entorno

Asegúrate de tener configurado:

\`\`\`env
CRON_SECRET=tu-secreto-aleatorio
NEXT_PUBLIC_SUPABASE_URL=tu-url
SUPABASE_SERVICE_ROLE_KEY=tu-service-role-key
\`\`\`

## Uso

### Para el cliente (firma de albarán):

1. Acceder a la URL de firma del albarán
2. Rellenar nombre y DNI
3. **(Opcional)** Hacer clic en "Tomar/Subir foto"
4. Capturar foto con la cámara o seleccionar archivo
5. Ver preview de la foto
6. Firmar en el canvas
7. Hacer clic en "Aceptar y firmar"

La foto se sube automáticamente al hacer clic en "Aceptar y firmar".

### Para el administrador:

Ver fotos próximas a eliminar:

\`\`\`sql
SELECT * FROM fotos_albaranes_proximas_eliminar;
\`\`\`

Limpiar fotos manualmente (sin esperar al cron):

\`\`\`sql
SELECT * FROM limpiar_fotos_albaranes_antiguas();
\`\`\`

## Consideraciones

- **Tamaño máximo**: 5MB por imagen
- **Formatos soportados**: JPG, PNG, WEBP, etc. (cualquier formato de imagen)
- **Retención**: 4 meses desde la fecha de captura
- **Storage**: Se almacenan en `imagenes/albaranes/` en Supabase Storage
- **Nomenclatura**: `[albaranId]_[timestamp].[extension]`

## Monitoreo

### Ver próximas fotos a eliminar (< 15 días)

\`\`\`sql
SELECT 
  numero_albaran,
  foto_fecha,
  dias_hasta_eliminar
FROM fotos_albaranes_proximas_eliminar;
\`\`\`

### Estadísticas de almacenamiento

\`\`\`sql
SELECT 
  COUNT(*) as total_fotos,
  COUNT(*) FILTER (WHERE foto_fecha < NOW() - INTERVAL '3 months') as proximas_eliminar
FROM albaranes
WHERE foto_entrega IS NOT NULL;
\`\`\`

## Troubleshooting

### La foto no se sube

1. Verificar permisos del bucket `imagenes` en Supabase Storage
2. Verificar que `SUPABASE_SERVICE_ROLE_KEY` está configurado
3. Revisar logs del endpoint `/api/albaranes/[id]/foto`

### El cron no elimina fotos

1. Verificar que `CRON_SECRET` está configurado en Vercel
2. Verificar que la función `limpiar_fotos_albaranes_antiguas()` existe en Supabase
3. Revisar logs del cron en Vercel Dashboard > Cron Jobs

### Las fotos siguen después de 4 meses

El cron se ejecuta el día 1 de cada mes. Las fotos con más de 4 meses se eliminan en la siguiente ejecución del cron.

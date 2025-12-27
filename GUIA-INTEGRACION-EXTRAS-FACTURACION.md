# Guía de Integración - Extras y Facturación Recurrente

## ✅ Pasos Completados

### 1. Scripts SQL Creados
- ✅ `scripts/22-create-extras-tables.sql` - Tablas para extras
- ✅ `scripts/23-create-facturacion-recurrente.sql` - Sistema de facturación recurrente

### 2. Acciones del Servidor
- ✅ `app/actions/extras-actions.ts` - CRUD completo para extras
- ✅ `app/actions/facturacion-recurrente-actions.ts` - Gestión de facturación recurrente

### 3. Componentes UI
- ✅ `components/reservas/extras-reserva-manager.tsx` - Gestión de extras en reservas
- ✅ `components/pedidos/extras-pedido-manager.tsx` - Gestión de extras en pedidos
- ✅ `components/reservas/reserva-detalles.tsx` - Actualizado con extras
- ✅ `components/pedidos/pedido-detalles.tsx` - Nuevo componente con extras

### 4. Páginas Actualizadas
- ✅ `app/reservas/[id]/page.tsx` - Usa ReservaDetalles con extras
- ✅ `app/pedidos/[id]/page.tsx` - Usa PedidoDetalles con extras

### 5. Cron Job Configurado
- ✅ `app/api/cron/facturas-recurrentes/route.ts` - Endpoint del Cron
- ✅ `vercel.json` - Configuración de Vercel Cron (2 AM diario)
- ✅ `.env.example` - Documentación de variables de entorno

---

## 📋 Pasos para Completar la Integración

### 1. Ejecutar Scripts SQL en Supabase

\`\`\`bash
# Accede a Supabase SQL Editor y ejecuta en orden:

1. scripts/22-create-extras-tables.sql
2. scripts/23-create-facturacion-recurrente.sql
\`\`\`

Verás mensajes de confirmación al final de cada script.

### 2. Configurar Variable de Entorno para Cron

Agrega esta variable de entorno en tu proyecto de Vercel:

\`\`\`bash
# Generar un secreto aleatorio
openssl rand -base64 32

# Agregar en Vercel:
# Settings → Environment Variables
CRON_SECRET=tu_secreto_generado
\`\`\`

O en tu archivo `.env.local` para desarrollo:

\`\`\`bash
CRON_SECRET=desarrollo-local-secret
\`\`\`

### 3. Verificar la Integración

#### A. Probar Extras en Reservas

1. Ir a una reserva existente: `/reservas/[id]`
2. Verás una nueva sección "Extras y Servicios Adicionales"
3. Click en "Agregar Extra"
4. Selecciona un tipo predefinido o crea uno personalizado
5. Los precios se calculan automáticamente según días

#### B. Probar Extras en Pedidos

1. Ir a un pedido existente: `/pedidos/[id]`
2. Verás la misma sección de extras
3. Agrega transporte, mantenimiento, etc.
4. El total se actualiza automáticamente

#### C. Probar Facturación Recurrente

**Crear un pedido de prueba (>30 días):**

\`\`\`sql
-- En Supabase SQL Editor:
INSERT INTO pedidos (
  numero_pedido,
  cliente_nombre,
  fecha_inicio,
  fecha_fin,
  estado,
  subtotal,
  iva,
  total
) VALUES (
  'PEDIDO-TEST-001',
  'Cliente Prueba',
  '2025-01-01',
  '2025-03-31',  -- 90 días (3 meses)
  'confirmado',
  3000,
  630,
  3630
);
\`\`\`

**Activar facturación recurrente desde código:**

\`\`\`typescript
import { 
  activarFacturacionRecurrente,
  verificarRequiereFacturacionRecurrente 
} from "@/app/actions/facturacion-recurrente-actions"

// Verificar si es elegible
const { requiere } = await verificarRequiereFacturacionRecurrente(pedidoId)

if (requiere) {
  // Activar facturación mensual
  await activarFacturacionRecurrente({
    pedido_id: pedidoId,
    frecuencia: 'mensual',
    dia_facturacion: 1,  // Día 1 de cada mes
    notas: 'Facturación automática mensual'
  })
}
\`\`\`

**Probar el Cron manualmente:**

\`\`\`bash
# En desarrollo:
curl http://localhost:3000/api/cron/facturas-recurrentes

# En producción (con autenticación):
curl -H "Authorization: Bearer TU_CRON_SECRET" \
  https://tu-dominio.vercel.app/api/cron/facturas-recurrentes
\`\`\`

### 4. Verificar que Funciona

#### Checklist de Extras:

- [ ] Puedo agregar un extra de transporte a una reserva
- [ ] El precio se calcula automáticamente según días
- [ ] Puedo editar el precio de un extra manualmente
- [ ] Puedo eliminar un extra
- [ ] El total de la reserva/pedido se actualiza automáticamente
- [ ] Los extras predefinidos aparecen en el selector
- [ ] Puedo crear extras personalizados

#### Checklist de Facturación Recurrente:

- [ ] Se detectan automáticamente pedidos >30 días
- [ ] Puedo activar facturación recurrente en un pedido largo
- [ ] Se generan registros de facturas pendientes
- [ ] El Cron job ejecuta sin errores
- [ ] Las facturas se marcan como procesadas
- [ ] El prorrateo de días es correcto

---

## 🔧 Configuración Avanzada

### Cambiar Frecuencia del Cron

Edita `vercel.json`:

\`\`\`json
{
  "crons": [
    {
      "path": "/api/cron/facturas-recurrentes",
      "schedule": "0 2 * * *"  // Formato: minuto hora día mes día-semana
    }
  ]
}
\`\`\`

**Ejemplos de programación:**

- `"0 2 * * *"` - Diario a las 2 AM
- `"0 */6 * * *"` - Cada 6 horas
- `"0 0 1 * *"` - Primer día del mes a medianoche
- `"0 9 * * 1"` - Lunes a las 9 AM

### Agregar Notificaciones por Email

Edita `app/api/cron/facturas-recurrentes/route.ts`:

\`\`\`typescript
if (resultado.success) {
  // Enviar email con resumen
  await enviarEmailResumen({
    procesadas: resultado.data.procesadas,
    errores: resultado.data.errores
  })
  
  return NextResponse.json({ ... })
}
\`\`\`

### Crear Tipos de Extras Personalizados

Desde Supabase SQL Editor:

\`\`\`sql
INSERT INTO tipos_extras (
  nombre,
  descripcion,
  tipo_calculo,
  precio_base,
  activo
) VALUES (
  'Seguro Premium',
  'Cobertura completa contra daños',
  'fijo',
  150.00,
  true
);
\`\`\`

---

## 📊 Monitoreo y Logs

### Ver Logs del Cron en Vercel

1. Ir a tu proyecto en Vercel
2. Click en "Deployments"
3. Click en el deployment activo
4. Click en "Functions"
5. Buscar `/api/cron/facturas-recurrentes`

### Consultar Facturas Generadas

\`\`\`sql
-- Ver facturas recurrentes pendientes
SELECT 
  fr.*,
  p.numero_pedido,
  p.cliente_nombre
FROM facturas_recurrentes fr
JOIN pedidos p ON fr.pedido_id = p.id
WHERE fr.estado = 'pendiente'
ORDER BY fr.created_at DESC;

-- Ver configuraciones activas
SELECT 
  fc.*,
  p.numero_pedido,
  p.cliente_nombre
FROM facturacion_recurrente fc
JOIN pedidos p ON fc.pedido_id = p.id
WHERE fc.activa = true
ORDER BY fc.fecha_proxima_factura;
\`\`\`

### Dashboard de Estadísticas

\`\`\`sql
-- Resumen de facturación recurrente
SELECT 
  COUNT(*) as total_configuraciones,
  SUM(cantidad_facturas_generadas) as facturas_generadas,
  COUNT(CASE WHEN activa = true THEN 1 END) as activas
FROM facturacion_recurrente;

-- Extras más usados
SELECT 
  te.nombre,
  COUNT(*) as veces_usado,
  SUM(ep.subtotal) as ingresos_totales
FROM tipos_extras te
LEFT JOIN extras_pedido ep ON te.id = ep.tipo_extra_id
GROUP BY te.id, te.nombre
ORDER BY veces_usado DESC
LIMIT 10;
\`\`\`

---

## 🐛 Solución de Problemas Comunes

### 1. El Cron no se ejecuta

**Síntoma:** No se generan facturas automáticamente

**Soluciones:**
- Verifica que `vercel.json` esté en la raíz del proyecto
- Redeploy el proyecto en Vercel después de agregar el Cron
- Verifica que `CRON_SECRET` esté configurado en Vercel
- Revisa los logs en Vercel → Functions

### 2. Error "No autorizado" en el Cron

**Síntoma:** El Cron devuelve 401

**Solución:**
\`\`\`bash
# Verifica que la variable esté configurada
vercel env ls

# Si falta, agrégala:
vercel env add CRON_SECRET
\`\`\`

### 3. Los extras no actualizan el total

**Síntoma:** Agrego extras pero el total no cambia

**Soluciones:**
- Verifica que los triggers estén creados:
  \`\`\`sql
  SELECT * FROM pg_trigger 
  WHERE tgname LIKE '%extras%';
  \`\`\`
- Ejecuta manualmente:
  \`\`\`sql
  SELECT recalcular_total_pedido_con_extras('pedido-id');
  \`\`\`

### 4. Error al activar facturación recurrente

**Síntoma:** "El pedido no requiere facturación recurrente"

**Solución:**
\`\`\`sql
-- Verifica la duración del pedido
SELECT 
  numero_pedido,
  fecha_inicio,
  fecha_fin,
  (fecha_fin - fecha_inicio) as dias,
  pedido_requiere_facturacion_recurrente(id) as requiere
FROM pedidos
WHERE id = 'tu-pedido-id';

-- Debe ser > 30 días
\`\`\`

### 5. El componente de extras no aparece

**Síntoma:** No veo la sección de extras en detalles

**Soluciones:**
- Verifica que hayas ejecutado los scripts SQL
- Refresca la página (Ctrl+R o Cmd+R)
- Verifica la consola del navegador para errores
- Comprueba que las tablas existan:
  \`\`\`sql
  SELECT * FROM tipos_extras LIMIT 1;
  SELECT * FROM extras_pedido LIMIT 1;
  \`\`\`

---

## 📚 Recursos Adicionales

- **Documentación completa:** Ver `SISTEMA-EXTRAS-FACTURACION-RECURRENTE.md`
- **Vercel Cron:** https://vercel.com/docs/cron-jobs
- **Supabase Functions:** https://supabase.com/docs/guides/database/functions

---

## ✅ Checklist Final

Marca cuando completes cada paso:

### Scripts SQL:
- [ ] Ejecutado `22-create-extras-tables.sql`
- [ ] Ejecutado `23-create-facturacion-recurrente.sql`
- [ ] Verificado que las tablas existen en Supabase

### Variables de Entorno:
- [ ] Agregado `CRON_SECRET` en Vercel (producción)
- [ ] Agregado `CRON_SECRET` en `.env.local` (desarrollo)

### Pruebas Funcionales:
- [ ] Extras funcionan en reservas
- [ ] Extras funcionan en pedidos
- [ ] Totales se actualizan automáticamente
- [ ] Cron job se ejecuta correctamente
- [ ] Facturas recurrentes se generan

### Deployment:
- [ ] Push del código a repositorio
- [ ] Deploy en Vercel
- [ ] Verificado que el Cron esté activo en Vercel

### Documentación:
- [ ] Equipo informado sobre nuevas funcionalidades
- [ ] Documentación de uso creada para usuarios finales

---

¡Todo listo! 🎉

Si tienes problemas, revisa la sección de **Solución de Problemas** o consulta los logs en Vercel.

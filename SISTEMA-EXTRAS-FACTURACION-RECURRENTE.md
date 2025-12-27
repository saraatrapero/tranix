# Sistema de Extras y Facturación Recurrente

## Resumen de Funcionalidades Implementadas

### 1. 📦 Extras para Reservas y Pedidos

Sistema completo para agregar servicios adicionales (transporte, mantenimiento, etc.) a reservas y pedidos.

#### Características:
- **Tipos de extras predefinidos** en catálogo configurable
- **Cálculo flexible**: precio fijo, por día, o por artículo
- **Precio manual**: puedes modificar el precio al agregar cada extra
- **Actualización automática de totales**: incluye IVA (21%)

#### Tipos de Extras Predefinidos:
1. **Transporte - Entrega** (€50 fijo)
2. **Transporte - Recogida** (€50 fijo)
3. **Mantenimiento diario** (€30/día - se calcula automáticamente según duración)
4. **Montaje de estructuras** (€150 fijo)
5. **Desmontaje de estructuras** (€100 fijo)
6. **Limpieza post-evento** (€80 fijo)

#### Ejemplo de Uso:
\`\`\`
Reserva: 10-15 Nov (5 días)
- Transporte Entrega: €50 x 1 = €50
- Mantenimiento: €30 x 5 días = €150
- Transporte Recogida: €50 x 1 = €50
-----------------------------------------
Total Extras: €250
\`\`\`

---

### 2. 🔁 Facturación Recurrente para Pedidos Largos

Sistema automático para generar facturas mensuales en pedidos de más de 30 días.

#### Características:
- **Detección automática**: si un pedido dura más de 1 mes, se puede activar facturación recurrente
- **Frecuencias disponibles**: mensual, quincenal, semanal
- **Prorrateo automático**: calcula el importe de cada factura proporcionalmente
- **Gestión de periodos**: mantiene control de qué períodos ya fueron facturados

#### Cómo Funciona:

**Ejemplo: Pedido de 3 meses (Enero-Marzo)**

1. **Activar facturación recurrente** en el pedido
   - Frecuencia: Mensual
   - Día de facturación: 1 (primer día del mes)

2. **El sistema generará**:
   - Factura 1: 01 Ene - 31 Ene (31 días)
   - Factura 2: 01 Feb - 28 Feb (28 días)
   - Factura 3: 01 Mar - 31 Mar (31 días)

3. **Cálculo de cada factura**:
   \`\`\`
   Total Pedido: €3,000
   Días totales: 90 días
   Precio por día: €3,000 / 90 = €33.33/día
   
   Factura Enero (31 días): €33.33 x 31 = €1,033.33 + IVA
   Factura Febrero (28 días): €33.33 x 28 = €933.24 + IVA
   Factura Marzo (31 días): €33.33 x 31 = €1,033.33 + IVA
   \`\`\`

---

## 🗄️ Estructura de Base de Datos

### Nuevas Tablas Creadas:

#### Para Extras:
1. **tipos_extras** - Catálogo de servicios disponibles
2. **extras_pedido** - Extras aplicados a pedidos
3. **extras_reserva** - Extras aplicados a reservas

#### Para Facturación Recurrente:
1. **facturacion_recurrente** - Configuración de facturación automática
2. **facturas_recurrentes** - Registro de facturas generadas

---

## 📁 Archivos Creados

### Scripts SQL:
- `scripts/22-create-extras-tables.sql` - Tablas y funciones para extras
- `scripts/23-create-facturacion-recurrente.sql` - Sistema de facturación recurrente

### Acciones del Servidor:
- `app/actions/extras-actions.ts` - CRUD completo para extras
- `app/actions/facturacion-recurrente-actions.ts` - Gestión de facturación recurrente

### Componentes UI:
- `components/reservas/extras-reserva-manager.tsx` - Gestión de extras en reservas
- `components/pedidos/extras-pedido-manager.tsx` - Gestión de extras en pedidos

---

## 🚀 Cómo Usar

### 1. Ejecutar Scripts SQL (en orden):

\`\`\`bash
# En Supabase SQL Editor:
1. Ejecutar: 22-create-extras-tables.sql
2. Ejecutar: 23-create-facturacion-recurrente.sql
\`\`\`

### 2. Integrar Componentes en Páginas Existentes

#### En Página de Detalles de Reserva:
\`\`\`tsx
import { ExtrasReservaManager } from "@/components/reservas/extras-reserva-manager"

// Dentro del componente:
<ExtrasReservaManager
  reservaId={reserva.id}
  fechaInicio={reserva.fecha_inicio}
  fechaFin={reserva.fecha_fin}
  onUpdate={() => cargarReserva()} // Recargar datos después de cambios
/>
\`\`\`

#### En Página de Detalles de Pedido:
\`\`\`tsx
import { ExtrasPedidoManager } from "@/components/pedidos/extras-pedido-manager"

// Dentro del componente:
<ExtrasPedidoManager
  pedidoId={pedido.id}
  fechaInicio={pedido.fecha_inicio}
  fechaFin={pedido.fecha_fin}
  onUpdate={() => cargarPedido()}
/>
\`\`\`

### 3. Activar Facturación Recurrente (Programáticamente)

\`\`\`tsx
import { 
  verificarRequiereFacturacionRecurrente,
  activarFacturacionRecurrente 
} from "@/app/actions/facturacion-recurrente-actions"

// Verificar si el pedido es elegible
const verificacion = await verificarRequiereFacturacionRecurrente(pedidoId)

if (verificacion.requiere) {
  // Activar facturación mensual
  const resultado = await activarFacturacionRecurrente({
    pedido_id: pedidoId,
    frecuencia: 'mensual',
    dia_facturacion: 1, // Día 1 de cada mes
    notas: 'Facturación automática mensual'
  })
}
\`\`\`

### 4. Procesar Facturas Pendientes (Tarea Diaria)

Crear un endpoint API para ejecutar diariamente:

\`\`\`tsx
// app/api/cron/facturas-recurrentes/route.ts
import { procesarFacturasRecurrentesPendientes } from "@/app/actions/facturacion-recurrente-actions"

export async function GET() {
  const resultado = await procesarFacturasRecurrentesPendientes()
  
  return Response.json({
    procesadas: resultado.data?.procesadas || 0,
    errores: resultado.data?.errores || 0
  })
}
\`\`\`

Configurar en Vercel Cron:
\`\`\`json
// vercel.json
{
  "crons": [{
    "path": "/api/cron/facturas-recurrentes",
    "schedule": "0 2 * * *"
  }]
}
\`\`\`

---

## 📊 Funciones SQL Útiles

### Verificar si un pedido necesita facturación recurrente:
\`\`\`sql
SELECT pedido_requiere_facturacion_recurrente('pedido-uuid-aqui');
\`\`\`

### Activar facturación recurrente manualmente:
\`\`\`sql
SELECT activar_facturacion_recurrente(
  'pedido-uuid-aqui',
  'mensual',  -- frecuencia
  1           -- día de facturación
);
\`\`\`

### Generar factura del periodo actual:
\`\`\`sql
SELECT generar_factura_periodo('facturacion-recurrente-uuid-aqui');
\`\`\`

### Procesar todas las facturas pendientes:
\`\`\`sql
SELECT * FROM procesar_facturas_recurrentes_pendientes();
\`\`\`

---

## ✅ Lista de Verificación Post-Implementación

- [ ] Ejecutar script `22-create-extras-tables.sql` en Supabase
- [ ] Ejecutar script `23-create-facturacion-recurrente.sql` en Supabase
- [ ] Integrar `ExtrasReservaManager` en página de detalles de reserva
- [ ] Integrar `ExtrasPedidoManager` en página de detalles de pedido
- [ ] Crear endpoint `/api/cron/facturas-recurrentes`
- [ ] Configurar Vercel Cron para ejecución diaria
- [ ] Probar agregar extras con diferentes tipos de cálculo
- [ ] Probar facturación recurrente con pedido de +30 días
- [ ] Verificar que los totales se actualicen correctamente
- [ ] Documentar tipos de extras personalizados si se añaden

---

## 🎯 Próximos Pasos Sugeridos

1. **Crear página de configuración de tipos de extras**
   - Permitir agregar/editar tipos predefinidos
   - Ubicación sugerida: `/configuracion/extras`

2. **Panel de facturación recurrente**
   - Ver todas las configuraciones activas
   - Historial de facturas generadas
   - Ubicación sugerida: `/facturacion/recurrente`

3. **Notificaciones**
   - Email cuando se genera una factura recurrente
   - Alertas si hay errores en generación

4. **Reportes**
   - Ingresos por extras (transporte, mantenimiento, etc.)
   - Proyección de ingresos por facturación recurrente

---

## 🐛 Solución de Problemas

### Los totales no se actualizan:
- Verificar que los triggers estén creados correctamente
- Ejecutar manualmente: `SELECT recalcular_total_pedido_con_extras('pedido-id')`

### Error al activar facturación recurrente:
- Verificar que el pedido dure más de 30 días
- Comprobar que no exista ya una configuración activa

### Facturas no se generan automáticamente:
- Verificar que el Cron job esté configurado
- Comprobar logs del endpoint `/api/cron/facturas-recurrentes`
- Ejecutar manualmente: `SELECT procesar_facturas_recurrentes_pendientes()`

---

## 📞 Contacto para Soporte

Si tienes dudas sobre la implementación, consulta:
- Documentación de Supabase: https://supabase.com/docs
- Código fuente en: `/app/actions/extras-actions.ts`
- Funciones SQL en: `/scripts/22-create-extras-tables.sql`

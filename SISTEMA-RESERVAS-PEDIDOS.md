# Sistema de Reservas y Pedidos

## 📋 Conceptos 

### RESERVA
- **Estado**: Provisional, no confirmado
- **Propósito**: Cliente solicita artículos para unas fechas
- **Compromiso**: Bajo - Se puede cancelar sin penalización
- **Duración**: Tiene fecha de expiración (por defecto 7 días)
- **Número**: Formato `RES-YYYYMMDD-XXXX` (Ej: `RES-20251030-0001`)

### PEDIDO  
- **Estado**: Confirmado
- **Propósito**: Compromiso real de alquiler
- **Compromiso**: Alto - Compromiso con el cliente
- **Origen**: Puede venir de una reserva o crearse directamente
- **Número**: Formato `PED-YYYYMMDD-XXXX` (Ej: `PED-20251030-0001`)

## 🔄 Flujos de Trabajo

### Flujo 1: Reserva → Pedido
\`\`\`
1. Cliente crea RESERVA (estado: provisional)
   ↓
2. Admin revisa disponibilidad
   ↓
3. Admin convierte RESERVA en PEDIDO (estado: confirmado)
   ↓
4. Reserva pasa a estado: convertida_a_pedido
\`\`\`

### Flujo 2: Pedido Directo
\`\`\`
1. Cliente o Admin crea PEDIDO directamente (estado: confirmado)
   ↓
2. No hay reserva previa
   ↓
3. tipo_origen: 'directo'
\`\`\`

## 🗄️ Estructura de Base de Datos

### Tabla `reservas`
- `id`: UUID
- `numero_reserva`: Único (RES-...)
- `cliente_*`: Datos del cliente
- `fecha_inicio`, `fecha_fin`: Período de alquiler
- `fecha_expiracion`: Cuándo caduca si no se confirma
- **`estado`**: `'provisional'`, `'expirada'`, `'cancelada'`, `'convertida_a_pedido'`
- `pedido_id`: Referencia al pedido si se convirtió
- `subtotal`, `iva`, `total`: Importes provisionales

### Tabla `items_reserva`
- `reserva_id`: Referencia a reserva
- `articulo_id`: Artículo reservado
- `cantidad`, `precio_unitario`, `subtotal`

### Tabla `pedidos` (actualizada)
- `reserva_origen_id`: NULL o referencia a reserva
- **`tipo_origen`**: `'directo'` o `'desde_reserva'`
- Resto de campos existentes

## 🎯 Estados de Reserva

| Estado | Descripción | Acciones Disponibles |
|--------|-------------|---------------------|
| `provisional` | Recién creada, esperando confirmación | Convertir a pedido, Cancelar |
| `expirada` | Pasó la fecha de expiración sin confirmar | Ver histórico |
| `cancelada` | Cancelada manualmente | Ver histórico |
| `convertida_a_pedido` | Ya se convirtió en pedido | Ver pedido asociado |

## 📝 Acciones Disponibles

### Archivo: `app/actions/reservas-actions.ts`

1. **`getReservas(filters)`**
   - Obtiene reservas con filtros (estado, fechas, búsqueda)
   
2. **`createReserva(formData)`**
   - Crea nueva reserva con items
   - Genera número automático
   - Calcula totales e IVA
   - Establece fecha de expiración

3. **`convertirReservaAPedido(reservaId)`**
   - Convierte reserva en pedido confirmado
   - Copia todos los datos e items
   - Actualiza estados
   - Genera número de pedido

4. **`cancelarReserva(reservaId, motivo?)`**
   - Cancela una reserva provisional
   - Opcional: añade motivo

## 🚀 Implementación

### 1. Ejecutar SQL
\`\`\`bash
# En Supabase SQL Editor, ejecutar:
scripts/17-separar-reservas-pedidos.sql
\`\`\`

Este script:
- ✅ Crea tabla `reservas`
- ✅ Crea tabla `items_reserva`
- ✅ Añade columnas a `pedidos` para vincular con reservas
- ✅ Crea función `generar_numero_reserva()`
- ✅ Crea vista combinada `vista_reservas_pedidos`
- ✅ Configura políticas RLS

### 2. Usar las Acciones

\`\`\`typescript
import { 
  createReserva, 
  convertirReservaAPedido, 
  cancelarReserva 
} from "@/app/actions/reservas-actions"

// Crear reserva
const resultado = await createReserva({
  cliente_nombre: "Juan Pérez",
  cliente_email: "juan@ejemplo.com",
  fecha_inicio: "2025-11-01",
  fecha_fin: "2025-11-05",
  items: [
    {
      articulo_id: "uuid",
      articulo_codigo: "SIL-001",
      articulo_nombre: "Silla Chiavari",
      cantidad: 50,
      precio_unitario: 5.50
    }
  ],
  dias_expiracion: 7 // Opcional, por defecto 7
})

// Convertir a pedido
const pedido = await convertirReservaAPedido(reservaId)

// Cancelar
await cancelarReserva(reservaId, "Cliente canceló")
\`\`\`

### 3. UI Recomendada

**Página de Reservas (`/reservas`):**
- Lista de reservas con filtros por estado
- Badges de estado con colores
- Botón "Convertir a Pedido" para provisionales
- Botón "Cancelar" para provisionales
- Ver detalles con items

**Página de Pedidos (`/pedidos`):**  
- Lista de pedidos confirmados
- Indicador si viene de reserva o es directo
- Link a reserva origen si aplica

## 🎨 Sugerencias de UI

### Badges de Estado (Reservas)
\`\`\`tsx
const estadoColors = {
  provisional: "bg-yellow-100 text-yellow-800",
  expirada: "bg-red-100 text-red-800",
  cancelada: "bg-gray-100 text-gray-800",
  convertida_a_pedido: "bg-green-100 text-green-800",
}
\`\`\`

### Iconos
- 📅 Reserva provisional
- ✅ Pedido confirmado
- ⏰ Reserva a punto de expirar
- 🔄 Convertir reserva a pedido

## 📊 Reportes

Vista combinada para análisis:
\`\`\`sql
SELECT * FROM vista_reservas_pedidos
WHERE fecha_inicio >= '2025-11-01'
ORDER BY created_at DESC;
\`\`\`

Muestra tanto reservas como pedidos en una sola vista.

## ⚠️ Consideraciones

1. **Stock**: Al crear reserva, NO reducir stock. Solo reducir cuando se confirma el pedido.
2. **Expiración**: Implementar tarea programada para marcar reservas expiradas.
3. **Notificaciones**: Enviar email al cliente cuando:
   - Se crea la reserva
   - Se confirma (convierte a pedido)
   - Está próxima a expirar
4. **Precios**: Los precios en la reserva son provisionales, pueden cambiar al confirmar.

## 🔧 Próximos Pasos

1. ✅ Ejecutar SQL de migración
2. ✅ Acciones creadas
3. ⏳ Actualizar UI de reservas existente
4. ⏳ Crear botón "Convertir a Pedido"
5. ⏳ Añadir filtros por estado
6. ⏳ Implementar tarea de expiración automática

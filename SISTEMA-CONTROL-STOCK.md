# Sistema de Control de Stock Basado en Fechas

## Descripción General

Sistema implementado para controlar la disponibilidad de artículos en función de las fechas de reservas y pedidos existentes. Previene overbooking y garantiza que solo se puedan crear reservas/pedidos cuando hay stock suficiente disponible para el período solicitado.

## Arquitectura

### 1. Capa de Datos - `app/actions/stock-actions.ts`

#### `verificarDisponibilidad()`
**Propósito**: Verificar si hay stock disponible para un artículo en un rango de fechas específico.

**Parámetros**:
\`\`\`typescript
{
  articulo_id: string
  cantidad_solicitada: number
  fecha_inicio: string  // formato: YYYY-MM-DD
  fecha_fin: string
  excluir_reserva_id?: string  // Para excluir al editar reserva
  excluir_pedido_id?: string
}
\`\`\`

**Retorna**:
\`\`\`typescript
{
  success: boolean
  disponible: number  // Cantidad disponible
  total: number       // Stock total del artículo
  ocupado: number     // Cantidad ocupada en esas fechas
  solicitado: number  // Cantidad solicitada
  hayDisponibilidad: boolean
  mensaje: string
}
\`\`\`

**Lógica**:
1. Consulta el artículo y sus entidades totales
2. Busca todas las reservas activas (confirmada, pendiente, en_proceso) que se solapan con las fechas
3. Busca todos los pedidos activos (confirmado, en_proceso, preparando) que se solapan
4. Suma las cantidades ocupadas de todos los items que coinciden con el artículo
5. Calcula: `disponible = total - ocupado`
6. Valida: `hayDisponibilidad = disponible >= cantidad_solicitada`

**Detección de solapamiento**:
\`\`\`typescript
// Dos rangos se solapan si:
inicio1 <= fin2 && inicio2 <= fin1
\`\`\`

Ejemplos:
- Rango A: 10-15, Rango B: 12-18 → **SE SOLAPAN** ✅
- Rango A: 10-15, Rango B: 15-20 → **SE SOLAPAN** ✅ (mismo día cuenta)
- Rango A: 10-15, Rango B: 16-20 → **NO se solapan** ❌

#### `verificarDisponibilidadMultiple()`
Verifica múltiples artículos en una sola llamada. Útil para validar una reserva/pedido completo.

#### `getEntidadesDisponibles()`
Devuelve las entidades específicas (físicas) disponibles en un rango de fechas. Útil para el selector de entidades.

### 2. Capa de UI - `components/stock/verificador-stock.tsx`

#### `VerificadorStock`
Componente individual que verifica un solo artículo.

**Props**:
\`\`\`typescript
{
  articuloId: string
  articuloNombre: string
  cantidadSolicitada: number
  fechaInicio: string
  fechaFin: string
  onDisponibilidadChange?: (disponible: boolean) => void
}
\`\`\`

**Comportamiento**:
- Se ejecuta automáticamente cuando cambian las props (useEffect)
- Muestra indicadores visuales:
  - ✅ Verde: Stock disponible
  - ❌ Rojo: Stock insuficiente
  - ⏳ Gris: Verificando...
- Notifica al padre cuando cambia el estado

#### `VerificadorStockMultiple`
Componente que verifica múltiples artículos y agrega el estado.

**Comportamiento**:
- Renderiza un `VerificadorStock` por cada item
- Mantiene estado agregado de todos los artículos
- Notifica al padre: `todosDisponibles = todos tienen stock`

### 3. Integración en Formularios

#### `components/reservas/nueva-reserva-form.tsx`

**State agregado**:
\`\`\`typescript
const [todosDisponibles, setTodosDisponibles] = useState(true)
\`\`\`

**Ubicación del verificador**:
Se muestra después de la lista de artículos seleccionados, solo cuando:
- Hay fecha de inicio Y fecha de fin
- Hay al menos 1 artículo seleccionado

\`\`\`tsx
{formData.fechaInicio && formData.fechaFin && articulosSeleccionados.length > 0 && (
  <VerificadorStockMultiple
    items={articulosSeleccionados.map(art => ({
      articulo_id: art.id,
      articulo_nombre: art.nombre,
      cantidad: art.cantidad
    }))}
    fechaInicio={formData.fechaInicio}
    fechaFin={formData.fechaFin}
    onDisponibilidadChange={setTodosDisponibles}
  />
)}
\`\`\`

**Validación en botones**:
\`\`\`tsx
// Botón "Siguiente" (Paso 1)
<Button 
  onClick={siguientePaso}
  disabled={pasoActual === 1 && (!todosDisponibles || articulosSeleccionados.length === 0)}
>

// Botón "Crear Reserva/Pedido" (Paso Final)
<Button 
  onClick={crearReserva}
  disabled={!todosDisponibles || articulosSeleccionados.length === 0}
>
\`\`\`

## Flujo de Usuario

### Escenario 1: Reserva con Stock Disponible
1. Usuario selecciona fechas: 15-20 enero
2. Usuario agrega 3 mesas
3. Sistema verifica disponibilidad automáticamente
4. ✅ Muestra: "Hay 5 unidades disponibles"
5. Botón "Siguiente" habilitado
6. Usuario continúa con normalidad

### Escenario 2: Reserva sin Stock Suficiente
1. Usuario selecciona fechas: 10-15 enero
2. Usuario agrega 5 sillas
3. Sistema verifica disponibilidad
4. ❌ Muestra: "Solo hay 3 unidades disponibles, pero se solicitaron 5"
5. Botón "Siguiente" **deshabilitado**
6. Usuario debe:
   - Reducir cantidad a 3 o menos
   - Cambiar fechas
   - Seleccionar otro artículo

### Escenario 3: Cambio de Fechas
1. Usuario ya tiene artículos seleccionados
2. Usuario cambia fecha de inicio
3. Sistema **re-verifica automáticamente** (useEffect)
4. Estado de disponibilidad se actualiza
5. Botones se habilitan/deshabilitan según nuevo estado

### Escenario 4: Agregar Más Artículos
1. Usuario agrega artículo A (3 unidades) ✅
2. Sistema verifica: disponible
3. Usuario agrega artículo B (2 unidades) ❌
4. Sistema verifica: NO disponible
5. Botón "Siguiente" se deshabilita
6. Usuario ve qué artículo específico no tiene stock

## Casos Edge Manejados

### Mismo Día
Reserva de 10-10 enero cuenta como 1 día de ocupación.

### Solapamiento Parcial
- Reserva existente: 10-15
- Nueva reserva: 12-18
- Se cuenta como solapamiento completo (ocupado durante todo el período)

### Múltiples Reservas Solapadas
\`\`\`
Reserva A: 10-15 (2 unidades)
Reserva B: 12-18 (1 unidad)
Nueva: 13-14 (?)

Ocupado = 2 + 1 = 3 unidades
\`\`\`

### Edición de Reserva
Al editar una reserva existente, se excluye esa reserva del cálculo para no contarse a sí misma:
\`\`\`typescript
verificarDisponibilidad({
  ...
  excluir_reserva_id: reserva_actual.id
})
\`\`\`

### Estados Considerados
**Reservas**:
- `confirmada` ✅
- `pendiente` ✅
- `en_proceso` ✅
- `completada` ❌ (ya terminó, stock liberado)
- `cancelada` ❌ (no ocupa stock)

**Pedidos**:
- `confirmado` ✅
- `en_proceso` ✅
- `preparando` ✅
- `completado` ❌
- `cancelado` ❌

## Optimizaciones Futuras

### 1. Cache de Resultados
\`\`\`typescript
// Cachear por 30 segundos
const cacheKey = `${articulo_id}_${fecha_inicio}_${fecha_fin}`
if (cache.has(cacheKey) && cache.age < 30000) {
  return cache.get(cacheKey)
}
\`\`\`

### 2. Verificación Batch
En lugar de verificar artículo por artículo, enviar todos de una vez:
\`\`\`typescript
verificarDisponibilidadMultiple({
  items: [
    { articulo_id: '1', cantidad: 2 },
    { articulo_id: '2', cantidad: 5 }
  ],
  fecha_inicio: '2025-01-10',
  fecha_fin: '2025-01-15'
})
\`\`\`

### 3. Índices de Base de Datos
\`\`\`sql
-- Acelerar búsquedas de solapamiento
CREATE INDEX idx_reservas_fechas ON reservas(fecha_inicio, fecha_fin, estado);
CREATE INDEX idx_items_reserva_articulo ON items_reserva(articulo_id, reserva_id);
CREATE INDEX idx_pedidos_fechas ON pedidos(fecha_inicio, fecha_fin, estado);
\`\`\`

### 4. WebSocket para Updates en Tiempo Real
Si otro usuario reserva mientras este está en el formulario, notificar:
\`\`\`typescript
socket.on('stock_changed', ({ articulo_id }) => {
  revalidarStockArticulo(articulo_id)
})
\`\`\`

## Testing

### Casos de Prueba Mínimos

1. **Stock disponible - debe permitir**
   - 10 total, 3 ocupados, solicito 5 → ✅

2. **Stock insuficiente - debe bloquear**
   - 10 total, 8 ocupados, solicito 5 → ❌

3. **Sin solapamiento - debe permitir**
   - Reservas: 10-15
   - Nueva: 16-20 → ✅

4. **Solapamiento parcial - debe contar**
   - Reservas: 10-15 (5 unidades)
   - Nueva: 12-18 (3 unidades)
   - Total: 10, ocupado: 5 → solo 5 disponibles ✅

5. **Edición - debe excluir reserva actual**
   - Reserva actual: 10-15 (3 unidades)
   - Edito para 10-16 (4 unidades)
   - No debe contarse a sí misma → ✅

## Archivos Modificados/Creados

### Nuevos
- ✅ `app/actions/stock-actions.ts` - Lógica de verificación
- ✅ `components/stock/verificador-stock.tsx` - Componente UI

### Modificados
- ✅ `components/reservas/nueva-reserva-form.tsx` - Integración
- ✅ `components/pedidos/nuevo-pedido-form.tsx` - (pendiente si existe)

## Próximos Pasos Recomendados

1. **Integrar en edición de reservas** (`/reservas/[id]/editar`)
   - Usar `excluir_reserva_id` al verificar
   
2. **Agregar al calendario de disponibilidad**
   - Mostrar indicadores visuales de ocupación
   
3. **Dashboard de stock**
   - Vista general de artículos más reservados
   - Alertas cuando stock bajo
   
4. **Filtro de entidades por fecha**
   - En `SelectorEntidadesModal`, mostrar solo entidades disponibles
   
5. **Notificaciones**
   - Email cuando se agota stock
   - Alertas de overbooking si algo falla

## Soporte

Para dudas o problemas con el sistema de control de stock, revisar:
- Este documento
- `app/actions/stock-actions.ts` - comentarios en código
- Tests: `__tests__/stock-actions.test.ts` (crear)

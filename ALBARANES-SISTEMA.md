# Sistema de Albaranes Mejorado

## Cambios Implementados

### 1. **Tipo de Albarán (Entrega/Recogida)**

Cada albarán ahora tiene un campo `tipo` que puede ser:
- `entrega`: Albarán de entrega de material al cliente
- `recogida`: Albarán de recogida de material del cliente

### 2. **Creación Automática de Albaranes**

Cuando se crea un pedido, **automáticamente se generan 2 albaranes**:
1. **Albarán de Entrega**: Con fecha de la `fecha_inicio` del pedido
2. **Albarán de Recogida**: Con fecha de la `fecha_fin` del pedido

Ambos albaranes:
- Tienen números consecutivos (ej: ALB-2025-0001, ALB-2025-0002)
- Comparten la misma dirección del pedido
- Estado inicial: "pendiente"
- Se pueden gestionar independientemente

### 3. **Formulario de Nuevo Albarán**

El formulario ahora permite seleccionar el tipo de albarán:
- Selector desplegable para elegir "Entrega" o "Recogida"
- Auto-rellena dirección según el pedido seleccionado
- Valida que el tipo sea correcto antes de guardar

## Migración de Datos

### Para Bases de Datos Nuevas
Usa el script actualizado:
\`\`\`sql
scripts/04-create-facturacion-tables.sql
\`\`\`

### Para Bases de Datos Existentes
Ejecuta el script de migración:
\`\`\`sql
scripts/07-update-albaranes-tipo.sql
\`\`\`

Este script:
- Añade la columna `tipo` si no existe
- Establece 'entrega' como valor por defecto para albaranes existentes
- Crea índice para búsquedas eficientes
- Añade constraint de validación

## Flujo de Trabajo

### Creación de Pedido
\`\`\`typescript
// Al crear un pedido:
const resultado = await createPedido({ ...datos })

// Automáticamente se crean:
// - Albarán de Entrega (tipo: "entrega")
// - Albarán de Recogida (tipo: "recogida")
\`\`\`

### Creación Manual de Albarán
\`\`\`typescript
await createAlbaran({
  numero_albaran: "ALB-2025-0001",
  pedido_id: "uuid-del-pedido",
  tipo: "entrega", // o "recogida"
  fecha_emision: "2025-10-29",
  fecha_entrega: "2025-11-01",
  direccion_entrega: "Calle Principal 123",
  responsable_entrega: "Juan Pérez",
  observaciones: "Material frágil",
  estado: "pendiente"
})
\`\`\`

### Consultar Albaranes de un Pedido
\`\`\`typescript
const albaranes = await getAlbaranesByPedido(pedidoId)
// Retorna array con ambos albaranes ordenados (entrega primero)
\`\`\`

## Esquema de Base de Datos

\`\`\`sql
CREATE TABLE albaranes (
  id UUID PRIMARY KEY,
  numero_albaran VARCHAR(50) UNIQUE NOT NULL,
  pedido_id UUID REFERENCES pedidos(id),
  tipo VARCHAR(20) NOT NULL DEFAULT 'entrega', -- 'entrega' o 'recogida'
  fecha_emision DATE NOT NULL,
  fecha_entrega DATE,
  estado VARCHAR(50) DEFAULT 'pendiente',
  direccion_entrega TEXT NOT NULL,
  observaciones TEXT,
  responsable_entrega VARCHAR(255),
  firma_cliente TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
\`\`\`

## API de Acciones

### `createAlbaran(formData)`
Crea un albarán individual. Requiere especificar el tipo.

### `crearAlbaranesPedido(pedidoId, pedidoData)`
Crea ambos albaranes (entrega y recogida) para un pedido automáticamente.

### `getAlbaranesByPedido(pedidoId)`
Obtiene todos los albaranes de un pedido específico.

### `getAlbaranes()`
Lista todos los albaranes con información del cliente.

## Validaciones

- El campo `tipo` solo acepta "entrega" o "recogida"
- Cada pedido puede tener múltiples albaranes
- Los números de albarán son únicos
- La dirección de entrega es obligatoria

## Próximos Pasos Sugeridos

1. **Dashboard de Albaranes**: Vista diferenciada para entregas y recogidas pendientes
2. **Notificaciones**: Alertas cuando se aproxima fecha de entrega/recogida
3. **Firma Digital**: Captura de firma en el albarán (ya implementado parcialmente)
4. **Impresión**: Templates diferenciados para albaranes de entrega vs recogida
5. **Estados**: Workflow más detallado (pendiente → en ruta → entregado/recogido)

## Solución de Problemas

### Error: "no deja crear albaranes"
**Causa**: Faltaba el campo `tipo` en el formulario y validaciones.
**Solución**: Actualizado formulario y acciones para incluir tipo obligatorio.

### Error: "relation does not exist"
**Causa**: Tabla de albaranes no creada o sin columna tipo.
**Solución**: Ejecutar `04-create-facturacion-tables.sql` o `07-update-albaranes-tipo.sql`.

### Error: "Invalid input syntax for type uuid"
**Causa**: pedido_id no válido.
**Solución**: Verificar que se selecciona un pedido válido antes de crear el albarán.

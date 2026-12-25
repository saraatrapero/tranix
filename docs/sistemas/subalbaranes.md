# Sistema Mejorado de Subalbaranes

## 📋 Descripción General

El sistema de subalbaranes permite crear **albaranes jerárquicos** donde cada pedido genera:
- **1 albarán padre de ENTREGA** 
- **1 albarán padre de RECOGIDA**
- **N subalbaranes** (uno por cada extra del pedido)

Cada subalbaran representa un servicio específico que debe ser firmado independientemente.

## 🎯 Características Principales

### 1. Creación Automática de Subalbaranes

Cuando se crea un pedido con extras, el sistema genera automáticamente:

**Extras que generan subalbaranes de ENTREGA:**
- 🚚 **Transporte Ida**: Subalbaran para confirmar llegada del material
- 🔧 **Montaje**: Subalbaran para certificar instalación completada
- 🧹 **Limpieza** (cantidad N): N subalbaranes espaciados cada 7 días
- 👷 **Personal**: Subalbaran para presencia de personal adicional
- 🛡️ **Seguro**: Subalbaran para cobertura de seguro

**Extras que generan subalbaranes de RECOGIDA:**
- 🔧 **Desmontaje**: Subalbaran para certificar desinstalación
- 🚚 **Transporte Vuelta**: Subalbaran para confirmar recogida del material

### 2. Estados del Albarán Padre

El estado del albarán padre se calcula automáticamente basado en sus subalbaranes:

| Progreso | Estado | Color | Descripción |
|----------|--------|-------|-------------|
| 0% firmados | `pendiente` | 🔴 ROJO | Ningún servicio completado |
| 1-99% firmados | `parcial` | 🟡 AMARILLO | Algunos servicios completados |
| 100% firmados | `completado` | 🟢 VERDE | Todos los servicios completados |

**Actualización automática**: Al firmar un subalbaran, el sistema recalcula y actualiza el estado del padre mediante un trigger.

### 3. Interfaz de Usuario

#### Vista de Lista
\`\`\`
📦 ALB-2025-001 (Entrega)     Estado: 🟡 Parcial (50%)     [+]
  └─ 🚚 ALB-2025-001-S1 (Transporte Ida)      ✓ Firmado
  └─ 🔧 ALB-2025-001-S2 (Montaje)             Pendiente
  └─ 🧹 ALB-2025-001-S3 (Limpieza #1)         ✓ Firmado
  └─ 🧹 ALB-2025-001-S4 (Limpieza #2)         Pendiente
\`\`\`

- **Botón [+]**: Expande/colapsa los subalbaranes
- **Indicador visual**: Muestra X/Y servicios completados
- **Iconos distintivos**: Cada tipo de servicio tiene su propio icono y color

#### Acciones Disponibles
- **Ver Detalles**: Información completa del subalbaran
- **Ver PDF**: Generar PDF individual del subalbaran
- **Firmar**: Capturar firma digital (solo si no está firmado)

### 4. Sistema de Facturación

**Selección de Subalbaranes Individuales:**
- Las facturas pueden seleccionar subalbaranes específicos
- Un subalbaran solo puede facturarse UNA vez
- Los subalbaranes facturados quedan marcados y no se pueden volver a seleccionar

## 🗄️ Estructura de Base de Datos

### Tabla `albaranes`

\`\`\`sql
CREATE TABLE albaranes (
  id UUID PRIMARY KEY,
  numero_albaran TEXT NOT NULL,
  pedido_id UUID REFERENCES pedidos(id),
  tipo TEXT, -- 'entrega' o 'recogida'
  tipo_servicio TEXT, -- 'limpieza', 'transporte_ida', 'montaje', etc.
  fecha_emision TIMESTAMP,
  fecha_entrega DATE,
  estado TEXT, -- 'pendiente', 'parcial', 'completado'
  firma_cliente JSONB,
  
  -- Jerarquía
  es_subalbaran BOOLEAN DEFAULT false,
  albaran_padre_id UUID REFERENCES albaranes(id) ON DELETE CASCADE,
  numero_limpieza INTEGER, -- Solo para limpiezas (1, 2, 3, etc.)
  
  -- Otros campos...
  direccion_entrega TEXT,
  observaciones TEXT,
  responsable_entrega UUID,
  foto_entrega TEXT,
  foto_fecha TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_albaranes_padre ON albaranes(albaran_padre_id);
CREATE INDEX idx_albaranes_es_subalbaran ON albaranes(es_subalbaran);
CREATE INDEX idx_albaranes_tipo_servicio ON albaranes(tipo_servicio);
\`\`\`

## 🔧 Funciones SQL

### `crear_albaranes_completos(pedido_uuid)`

Función principal que crea la jerarquía completa de albaranes:

\`\`\`sql
SELECT * FROM crear_albaranes_completos('pedido-uuid-here');

-- Retorna:
-- {
--   "albaran_entrega_id": "uuid-entrega",
--   "albaran_recogida_id": "uuid-recogida",
--   "subalbaranes_ids": ["uuid1", "uuid2", "uuid3"],
--   "total_subalbaranes": 3
-- }
\`\`\`

**Lógica de creación:**
1. Crea albarán de ENTREGA (padre)
2. Crea albarán de RECOGIDA (padre)
3. Por cada extra del pedido:
   - Para cada cantidad del extra:
     - Crea un subalbaran
     - Asigna al padre correspondiente (entrega o recogida)
     - Calcula fecha de servicio según tipo
     - Genera número único de subalbaran

### `calcular_estado_albaran_padre(albaran_padre_uuid)`

Calcula el estado de un albarán padre:

\`\`\`sql
SELECT calcular_estado_albaran_padre('padre-uuid-here');
-- Retorna: 'pendiente' | 'parcial' | 'completado'
\`\`\`

### `get_resumen_albaran(albaran_uuid)`

Devuelve un resumen completo del albarán con progreso de subalbaranes:

\`\`\`sql
SELECT * FROM get_resumen_albaran('albaran-uuid-here');

-- Retorna JSON:
-- {
--   "id": "uuid",
--   "numero_albaran": "ALB-2025-001",
--   "tipo": "entrega",
--   "estado": "parcial",
--   "firma_cliente": false,
--   "subalbaranes": {
--     "total": 4,
--     "firmados": 2,
--     "pendientes": 2,
--     "porcentaje": 50.00,
--     "lista": [...]
--   }
-- }
\`\`\`

## 🎨 Componentes Frontend

### `AlbaranConSubalbaranes`

Componente expandible que muestra un albarán padre y sus subalbaranes:

\`\`\`tsx
<AlbaranConSubalbaranes
  albaran={albaran}
  onSignSubalbaran={(sub) => handleSign(sub)}
  onViewSubalbaranDetails={(id) => viewDetails(id)}
>
  {/* Contenido de la fila principal */}
</AlbaranConSubalbaranes>
\`\`\`

**Props:**
- `albaran`: Objeto con datos del albarán padre y array `subalbaranes`
- `onSignSubalbaran`: Callback al hacer clic en "Firmar" de un subalbaran
- `onViewSubalbaranDetails`: Callback al ver detalles de un subalbaran
- `children`: Contenido personalizado de la fila principal

### `albaranes-list.tsx`

Lista principal con estado visual mejorado:

\`\`\`tsx
// Lógica de estado
const subalbaranes = albaran.subalbaranes || []
const totalSub = subalbaranes.length
const firmadosSub = subalbaranes.filter(s => s.firma_cliente).length
const porcentaje = Math.round((firmadosSub / totalSub) * 100)

// Badge de estado
{firmadosSub === 0 && <Badge className="bg-red-500">Pendiente</Badge>}
{firmadosSub > 0 && firmadosSub < totalSub && <Badge className="bg-yellow-500">Parcial ({porcentaje}%)</Badge>}
{firmadosSub === totalSub && <Badge className="bg-green-500">Completado</Badge>}
\`\`\`

## 🚀 Flujo de Trabajo Completo

### 1. Creación de Pedido con Extras

\`\`\`typescript
// El usuario crea un pedido con:
const pedido = {
  cliente_id: "cliente-uuid",
  fecha_inicio: "2025-01-15",
  fecha_fin: "2025-01-22",
  items: [...],
  extras: [
    { tipo_extra: "transporte_ida", cantidad: 1 },
    { tipo_extra: "limpieza", cantidad: 3 },
    { tipo_extra: "transporte_vuelta", cantidad: 1 },
  ]
}

// Automáticamente se llama:
await crearAlbaranesPedido(pedido.id, pedido)
\`\`\`

### 2. Generación de Albaranes

\`\`\`
Pedido creado → crearAlbaranesPedido() → crear_albaranes_completos() SQL

Resultado:
  📦 ALB-2025-001 (Entrega) - Estado: ROJO
    └─ 🚚 ALB-2025-001-S1 (Transporte Ida)
    └─ 🧹 ALB-2025-001-S2 (Limpieza #1)
    └─ 🧹 ALB-2025-001-S3 (Limpieza #2)
    └─ 🧹 ALB-2025-001-S4 (Limpieza #3)
    
  📦 ALB-2025-002 (Recogida) - Estado: ROJO
    └─ 🚚 ALB-2025-002-S1 (Transporte Vuelta)
\`\`\`

### 3. Firma de Subalbaranes

\`\`\`
Usuario firma ALB-2025-001-S1 (Transporte Ida)
  ↓
Trigger actualiza estado del padre
  ↓
ALB-2025-001 cambia a AMARILLO (25% completado)
\`\`\`

### 4. Facturación

\`\`\`
Usuario crea nueva factura
  ↓
Sistema muestra solo subalbaranes firmados y no facturados
  ↓
Usuario selecciona:
  - ✓ ALB-2025-001-S1 (Transporte Ida)
  - ✓ ALB-2025-001-S2 (Limpieza #1)
  ↓
Factura generada → Subalbaranes marcados como facturados
  ↓
No pueden volver a seleccionarse
\`\`\`

## 📊 Vistas SQL

### `vista_albaranes_jerarquia`

Vista optimizada para consultas rápidas:

\`\`\`sql
SELECT * FROM vista_albaranes_jerarquia
WHERE pedido_id = 'pedido-uuid'
ORDER BY COALESCE(albaran_padre_id, id), es_subalbaran;

-- Devuelve:
-- id | numero_albaran | tipo | tipo_servicio | descripcion_tipo | total_subalbaranes | subalbaranes_firmados
\`\`\`

## 🔐 Triggers y Automatización

### `trigger_actualizar_estado_padre`

\`\`\`sql
CREATE TRIGGER trigger_actualizar_estado_padre
  AFTER INSERT OR UPDATE OF firma_cliente
  ON albaranes
  FOR EACH ROW
  EXECUTE FUNCTION actualizar_estado_padre_al_firmar();
\`\`\`

**Funcionalidad:**
- Se ejecuta automáticamente al insertar o actualizar `firma_cliente`
- Detecta si es un subalbaran
- Recalcula el estado del padre
- Actualiza el padre sin intervención manual

## 📈 Métricas y Reportes

### Consultas útiles

**Albaranes con progreso incompleto:**
\`\`\`sql
SELECT 
  a.numero_albaran,
  a.estado,
  COUNT(sub.id) as total_servicios,
  SUM(CASE WHEN sub.firma_cliente IS NOT NULL THEN 1 ELSE 0 END) as servicios_completados
FROM albaranes a
LEFT JOIN albaranes sub ON sub.albaran_padre_id = a.id
WHERE a.es_subalbaran = false
GROUP BY a.id, a.numero_albaran, a.estado
HAVING COUNT(sub.id) > 0 AND SUM(CASE WHEN sub.firma_cliente IS NOT NULL THEN 1 ELSE 0 END) < COUNT(sub.id);
\`\`\`

**Servicios pendientes por tipo:**
\`\`\`sql
SELECT 
  tipo_servicio,
  COUNT(*) as total_pendientes
FROM albaranes
WHERE es_subalbaran = true
  AND firma_cliente IS NULL
GROUP BY tipo_servicio
ORDER BY total_pendientes DESC;
\`\`\`

## 🔍 Debugging

### Verificar jerarquía de un pedido

\`\`\`sql
SELECT * FROM get_resumen_albaran('albaran-padre-uuid');
\`\`\`

### Ver todos los subalbaranes de un padre

\`\`\`sql
SELECT * FROM albaranes
WHERE albaran_padre_id = 'padre-uuid'
ORDER BY 
  CASE tipo_servicio
    WHEN 'transporte_ida' THEN 1
    WHEN 'montaje' THEN 2
    WHEN 'limpieza' THEN 3
    WHEN 'desmontaje' THEN 4
    WHEN 'transporte_vuelta' THEN 5
    ELSE 6
  END,
  numero_limpieza;
\`\`\`

## ⚠️ Consideraciones Importantes

1. **Orden de ejecución de scripts SQL**: Ejecutar en orden (22 → 24 → 27 → 31)
2. **Subalbaranes heredan dirección**: Todos los subalbaranes tienen la misma `direccion_entrega` que el padre
3. **Facturación granular**: Cada subalbaran se factura independientemente
4. **No se pueden eliminar subalbaranes individualmente**: Si se elimina el padre, se eliminan todos los hijos (CASCADE)
5. **PDF individual**: Cada subalbaran genera su propio PDF

## 🔄 Migración desde Sistema Antiguo

Si ya tienes albaranes creados con el sistema anterior:

\`\`\`sql
-- Los albaranes existentes sin albaran_padre_id se consideran padres
-- Los nuevos pedidos usarán automáticamente el sistema mejorado
-- No es necesario migrar datos antiguos
\`\`\`

## 📚 Referencias

- Script SQL: `scripts/31-mejorar-sistema-subalbaranes.sql`
- Acciones: `app/actions/albaranes-actions.ts`
- Componentes: `components/facturacion/albaran-con-subalbaranes.tsx`
- Lista: `components/facturacion/albaranes-list.tsx`

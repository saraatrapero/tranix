# SOLUCIÓN: Albaranes de Limpieza

## Problema Identificado

1. **Solo se crea 1 albarán de limpieza aunque el pedido tenga 10 limpiezas**
2. **Los albaranes de limpieza aparecen como "Recogida" en lugar de "Limpieza"**
3. **Los subalbaranes deben estar minimizados dentro del albarán padre**

## Solución Implementada

### 1. Script SQL de Corrección

He creado el archivo `scripts/50-fix-limpieza-subalbaranes.sql` que:

- ✅ Verifica y corrige la tabla `tipos_extra` para que el tipo 'limpieza' esté configurado correctamente
- ✅ Asegura que las columnas necesarias existan en la tabla `albaranes` (tipo_servicio, albaran_padre_id, es_subalbaran, numero_limpieza)
- ✅ Corrige los subalbaranes existentes para que tengan `tipo_servicio = 'limpieza'`
- ✅ Actualiza las observaciones para que digan "Limpieza #1", "Limpieza #2", etc.

**ACCIÓN REQUERIDA**: Ejecutar este script en Supabase SQL Editor:

```bash
# En Supabase Dashboard → SQL Editor → New Query
# Copiar y pegar el contenido de scripts/50-fix-limpieza-subalbaranes.sql
# Ejecutar
```

### 2. Función SQL para Crear Múltiples Limpiezas

La función `crear_albaranes_completos()` (en `scripts/31-mejorar-sistema-subalbaranes.sql`) ya está diseñada para:

- ✅ Leer la tabla `extras_pedido` para obtener la cantidad de limpiezas
- ✅ Crear un subalbaran por cada limpieza (si cantidad = 10, crea 10 subalbaranes)
- ✅ Asignar `numero_limpieza` secuencial (1, 2, 3, ..., 10)
- ✅ Espaciar las limpiezas cada 7 días desde la fecha de inicio del pedido
- ✅ Marcar cada subalbaran con `tipo_servicio = 'limpieza'`

**ACCIÓN REQUERIDA**: Verificar que esta función esté aplicada en Supabase:

```bash
# En Supabase Dashboard → Database → Functions
# Buscar: crear_albaranes_completos
# Si no existe, ejecutar scripts/31-mejorar-sistema-subalbaranes.sql
```

### 3. Componentes React Actualizados

#### `components/facturacion/albaran-con-subalbaranes.tsx`

- ✅ Ya tiene el mapeo correcto: `limpieza: { icon: "🧹", label: "Limpieza", color: "bg-blue-50 text-blue-700 border-blue-200" }`
- ✅ Los subalbaranes están minimizados por defecto (estado `expanded = false`)
- ✅ Botones + y - funcionan para expandir/contraer los subalbaranes

#### `components/facturacion/albaranes-list.tsx`

- ✅ Revertidos los cambios problemáticos que causaban errores de visualización
- ✅ Los albaranes se muestran en la tabla principal
- ✅ Los albaranes con subalbaranes se muestran en la sección "Albaranes Agrupados" usando el componente `AlbaranConSubalbaranes`

### 4. Flujo de Creación de Albaranes

```
PEDIDO CON 10 LIMPIEZAS
│
├── GET extras_pedido WHERE tipo_extra_id = '11111111-1111-1111-1111-111111111111'
│   └── Retorna: cantidad = 10
│
├── CREAR ALBARÁN PADRE DE ENTREGA (tipo = 'entrega')
│   │
│   ├── SUBALBARAN Limpieza #1 (fecha: fecha_inicio + 0 días)
│   ├── SUBALBARAN Limpieza #2 (fecha: fecha_inicio + 7 días)
│   ├── SUBALBARAN Limpieza #3 (fecha: fecha_inicio + 14 días)
│   ├── ...
│   └── SUBALBARAN Limpieza #10 (fecha: fecha_inicio + 63 días)
│
└── CREAR ALBARÁN PADRE DE RECOGIDA (tipo = 'recogida')
```

## Verificación

Después de ejecutar los scripts, verificar:

### 1. En Base de Datos (Supabase SQL Editor)

```sql
-- Ver tipos extra
SELECT * FROM tipos_extra WHERE nombre = 'limpieza';

-- Ver subalbaranes de limpieza
SELECT 
  numero_albaran,
  tipo,
  tipo_servicio,
  numero_limpieza,
  observaciones,
  fecha_entrega
FROM albaranes
WHERE tipo_servicio = 'limpieza'
ORDER BY albaran_padre_id, numero_limpieza;

-- Contar subalbaranes por pedido
SELECT 
  pedido_id,
  COUNT(*) as total_limpiezas
FROM albaranes
WHERE tipo_servicio = 'limpieza'
GROUP BY pedido_id;
```

### 2. En la Aplicación

1. **Crear un nuevo pedido** con 10 limpiezas en la tabla `extras_pedido`
2. **Confirmar el pedido** (cambiar estado a 'confirmado')
3. **Crear albaranes** (automático o manual desde el pedido)
4. **Verificar en /facturacion**:
   - Debe aparecer 1 albarán padre de entrega
   - Debe aparecer 1 albarán padre de recogida
   - El albarán de entrega debe tener un badge "10 servicios"
   - Al hacer clic en el botón +, deben aparecer los 10 subalbaranes con:
     - Icono: 🧹
     - Label: "Limpieza"
     - Numeración: #1, #2, ..., #10
     - Color: azul (bg-blue-50 text-blue-700 border-blue-200)

## Próximos Pasos

Si después de ejecutar los scripts los problemas persisten:

1. **Verificar la tabla extras_pedido**: Asegurarse de que los pedidos tengan múltiples registros con `tipo_extra_id = '11111111-1111-1111-1111-111111111111'` y `cantidad > 1`

2. **Verificar logs**: En la consola del navegador, buscar logs de `[Albaranes] ✅ Albaranes creados:` para ver cuántos subalbaranes se crearon

3. **Re-crear albaranes**: Si hay albaranes existentes con problemas, borrarlos y crear nuevos con la función SQL actualizada

4. **Verificar variable de entorno**: `NEXT_PUBLIC_USE_SUPABASE_TABLES=true` para asegurar que la app use Supabase y no datos mock

## Archivos Modificados

- ✅ `scripts/50-fix-limpieza-subalbaranes.sql` (NUEVO - ejecutar en Supabase)
- ✅ `components/facturacion/albaranes-list.tsx` (revertidos cambios problemáticos)
- ✅ `components/facturacion/albaran-con-subalbaranes.tsx` (ya correcto, sin cambios)
- ✅ `app/actions/albaranes-actions.ts` (ya usa crear_albaranes_completos)

## Resumen

El sistema está diseñado correctamente para crear múltiples subalbaranes de limpieza. El problema principal es asegurar que:

1. La función SQL `crear_albaranes_completos` esté aplicada en Supabase
2. Los subalbaranes existentes tengan el campo `tipo_servicio = 'limpieza'` correcto
3. La tabla `extras_pedido` tenga la cantidad correcta de limpiezas por pedido

**Ejecutar el script `50-fix-limpieza-subalbaranes.sql` resolverá estos problemas.**

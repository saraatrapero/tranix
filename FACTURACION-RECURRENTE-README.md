# Guía de Instalación - Facturación Recurrente con Extras

## ⚠️ IMPORTANTE: Si tienes el error "column 'categoria_id' does not exist"

Ejecuta PRIMERO este script:

\`\`\`sql
-- En Supabase SQL Editor - EJECUTAR PRIMERO SIEMPRE
\i scripts/00-setup-inicial-obligatorio.sql
\`\`\`

Este script crea las tablas básicas con `categoria_id`. **SIN ESTO, NINGÚN OTRO SCRIPT FUNCIONARÁ.**

## 🚀 Inicio Rápido (Después del setup)

Si es tu primera instalación, ejecuta este único script que hace todo automáticamente:

\`\`\`sql
-- En Supabase SQL Editor - UNA SOLA EJECUCIÓN
\i scripts/55-inicio-rapido-facturacion-recurrente.sql
\`\`\`

Este script ejecuta todos los pasos en orden correcto y proporciona feedback detallado.

## 📋 Instalación Manual (Paso a Paso)

Si prefieres control manual o tienes problemas específicos:

### 1. Scripts Base (OBLIGATORIOS - Ejecutar primero)
\`\`\`sql
-- ⚠️ IMPORTANTE: Ejecutar en este orden exacto
\i scripts/00-setup-inicial-obligatorio.sql  -- ✅ Crea tablas básicas con categoria_id
\i scripts/02-seed-data.sql                  -- ✅ Inserta datos usando categoria_id
\i scripts/22-create-extras-tables.sql       -- ✅ Sistema de extras
\i scripts/23-create-facturacion-recurrente.sql  -- ✅ Base facturación recurrente
\`\`\`

### 2. Scripts de Facturación Recurrente
\`\`\`sql
-- 🔍 DIAGNOSTICAR primero si hay problemas
\i scripts/54-diagnostico-tablas-columnas.sql

-- Verificar dependencias
\i scripts/53-verificacion-dependencias-facturacion-recurrente.sql

-- Implementar funciones
\i scripts/49-implementar-funciones-facturacion-recurrente.sql

-- Probar funcionalidad
\i scripts/50-prueba-facturacion-recurrente-extras.sql

-- Diagnosticar
\i scripts/51-diagnostico-facturacion-recurrente-extras.sql

-- Corregir facturas existentes (si es necesario)
\i scripts/52-correcion-facturas-recurrentes-sin-extras.sql
\`\`\`

## 🔍 Solución de Problemas

### Error: "column 'categoria_id' does not exist"
- **SOLUCIÓN INMEDIATA**: Ejecuta `\i scripts/00-setup-inicial-obligatorio.sql`
- **Qué hace**: Crea las tablas básicas con `categoria_id`
- **Después**: Ejecuta el resto de scripts normalmente
- **Prevención**: Siempre ejecuta el script 00 primero en cualquier instalación nueva

### Error: "column 'direccion' of relation 'clientes' does not exist"
- ✅ **Solucionado**: El script 50 ahora usa las columnas correctas (`calle`, `ciudad`, `codigo_postal`)

### Error: "insert or update on table 'items_pedido' violates foreign key constraint"
- ✅ **Solucionado**: El script 50 ahora crea los artículos con las columnas correctas antes de insertar los items

### Error: "cannot change name of input parameter 'p_facturacion_recurrente_id'"
- ✅ **Solucionado**: Los nombres de parámetros ahora coinciden entre SQL y TypeScript

### Error: "syntax error at or near ';'"
- ✅ **Solucionado**: Corregidos errores de sintaxis en los scripts

## 🎯 Resultado Esperado

Después de ejecutar todos los scripts:

1. ✅ **Tablas creadas**: `facturacion_recurrente`, `facturas_recurrentes`
2. ✅ **Funciones implementadas**: cálculo de totales con extras incluidos
3. ✅ **Datos de prueba**: cliente, pedido, artículos y extras creados
4. ✅ **Facturas generadas**: facturación recurrente funcionando correctamente
5. ✅ **Totales correctos**: incluyen artículos + extras + IVA (21%)

## 📊 Verificación

Ejecutar esta consulta para verificar que todo funciona:

\`\`\`sql
-- Ver totales de pedidos con extras
SELECT
  p.numero_pedido,
  p.subtotal,
  p.iva,
  p.total,
  COUNT(ep.id) as extras_count,
  SUM(ep.subtotal) as total_extras
FROM pedidos p
LEFT JOIN extras_pedido ep ON p.id = ep.pedido_id
WHERE p.numero_pedido = 'PED-TEST-RECURRENTE'
GROUP BY p.id, p.numero_pedido, p.subtotal, p.iva, p.total;

-- Ver facturas recurrentes generadas
SELECT
  fr.id,
  p.numero_pedido,
  fr.periodo_inicio,
  fr.periodo_fin,
  fr.subtotal,
  fr.iva,
  fr.total
FROM facturas_recurrentes fr
JOIN facturacion_recurrente f ON fr.facturacion_recurrente_id = f.id
JOIN pedidos p ON f.pedido_id = p.id
ORDER BY fr.created_at DESC;
\`\`\`

## 🚀 Próximos Pasos

Una vez instalados los scripts, la facturación recurrente funcionará automáticamente para pedidos largos (>30 días) e incluirá correctamente todos los extras en el cálculo de totales.

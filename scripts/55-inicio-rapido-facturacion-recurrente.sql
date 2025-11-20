-- ================================================
-- 55 - INICIO RÁPIDO FACTURACIÓN RECURRENTE
-- ================================================
-- Script maestro que ejecuta todos los scripts necesarios
-- en el orden correcto para instalar facturación recurrente

-- Paso 0: Setup inicial obligatorio
-- \echo '=== PASO 0: Setup inicial obligatorio ==='
-- \i scripts/00-setup-inicial-obligatorio.sql

-- Paso 1: Verificar estado actual
-- \echo '=== PASO 1: Verificando estado de la base de datos ==='
-- \i scripts/54-diagnostico-tablas-columnas.sql

-- Paso 2: Insertar datos de prueba
-- \echo '=== PASO 2: Insertando datos de prueba ==='
-- \i scripts/02-seed-data.sql

-- Paso 3: Sistema de extras
-- \echo '=== PASO 3: Sistema de extras ==='
-- \i scripts/22-create-extras-tables.sql

-- Paso 4: Base de facturación recurrente
-- \echo '=== PASO 4: Base de facturación recurrente ==='
-- \i scripts/23-create-facturacion-recurrente.sql

-- Paso 5: Verificar dependencias
-- \echo '=== PASO 5: Verificando dependencias ==='
-- \i scripts/53-verificacion-dependencias-facturacion-recurrente.sql

-- Paso 6: Implementar funciones
-- \echo '=== PASO 6: Implementando funciones ==='
-- \i scripts/49-implementar-funciones-facturacion-recurrente.sql

-- Paso 7: Probar funcionalidad
-- \echo '=== PASO 7: Probando funcionalidad ==='
-- \i scripts/50-prueba-facturacion-recurrente-extras.sql

-- Paso 8: Diagnóstico final
-- \echo '=== PASO 8: Diagnóstico final ==='
-- \i scripts/51-diagnostico-facturacion-recurrente-extras.sql

-- Resultado final
-- \echo '=== INSTALACIÓN COMPLETADA ==='
-- \echo 'Facturación recurrente con extras instalada correctamente'
-- \echo ''
-- \echo 'Para verificar que funciona:'
-- \echo '1. Accede a /pedidos en tu aplicación'
-- \echo '2. Crea un pedido de más de 30 días'
-- \echo '3. Activa facturación recurrente'
-- \echo '4. Las facturas se generarán automáticamente incluyendo extras'

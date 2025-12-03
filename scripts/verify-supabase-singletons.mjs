#!/usr/bin/env node

/**
 * Script de verificación de singletons de Supabase
 * 
 * Este script verifica que los clientes de Supabase se comporten como singletons verdaderos.
 * Ejecutar con: node scripts/verify-supabase-singletons.mjs
 */

import { createAdminClient } from '../lib/supabase/server.ts'

console.log('🔍 Verificando singletons de Supabase...\n')

// Simular múltiples importaciones
console.log('1️⃣ Primera llamada a createAdminClient():')
const client1 = createAdminClient()
console.log('   Cliente creado:', !!client1)

console.log('\n2️⃣ Segunda llamada a createAdminClient():')
const client2 = createAdminClient()
console.log('   Cliente creado:', !!client2)

console.log('\n3️⃣ Verificando que son la misma instancia:')
const sonIguales = client1 === client2
console.log('   ¿Son la misma instancia?', sonIguales ? '✅ SÍ' : '❌ NO')

if (sonIguales) {
  console.log('\n✅ ¡Éxito! Los singletons funcionan correctamente.')
  console.log('   No se crearán múltiples instancias de GoTrueClient.')
} else {
  console.log('\n❌ Error: Se están creando múltiples instancias.')
  console.log('   Esto causará el warning de "Multiple GoTrueClient instances".')
}

console.log('\n📊 Inspección de globalThis:')
const global = globalThis as any
console.log('   adminClient en globalThis:', !!global.adminClient)
console.log('   serverClientInstance en globalThis:', !!global.serverClientInstance)
console.log('   authClientInstance en globalThis:', !!global.authClientInstance)
console.log('   generalClientInstance en globalThis:', !!global.generalClientInstance)

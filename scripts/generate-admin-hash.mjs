/**
 * Script para generar hash bcrypt de admin123
 * Ejecutar con: node scripts/generate-admin-hash.mjs
 */

import bcrypt from 'bcryptjs'

async function generateHash() {
  const password = 'admin123'
  const hash = await bcrypt.hash(password, 10)
  
  console.log('\n========================================')
  console.log('HASH BCRYPT GENERADO PARA: admin123')
  console.log('========================================\n')
  console.log(hash)
  console.log('\n========================================')
  console.log('COPIA ESTE HASH AL SCRIPT SQL')
  console.log('========================================\n')
  
  console.log(`INSERT INTO usuarios_sistema (username, password_hash, email, nombre, apellidos, activo)
VALUES (
  'admin',
  '${hash}',
  'admin@empresa.com',
  'Administrador',
  'Sistema',
  true
)
ON CONFLICT (username) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  email = EXCLUDED.email;`)
  
  console.log('\n========================================\n')
}

generateHash()

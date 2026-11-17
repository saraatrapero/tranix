// Crea (o actualiza) el usuario admin de la tabla usuarios_sistema con una contraseña que ELIGES tú.
//
// Uso (la contraseña NO se guarda en el repo ni en el historial si la pasas por variable de entorno):
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ADMIN_PASSWORD='tu-clave-larga' \
//     node scripts/create-first-admin.mjs [usuario] [email]
//
// Sustituye a las antiguas rutas /api/setup-admin, /api/init-admin y /api/generate-hash.
import { createClient } from "@supabase/supabase-js"
import bcrypt from "bcryptjs"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const password = process.env.ADMIN_PASSWORD
const username = (process.argv[2] || "admin").toLowerCase()
const email = process.argv[3] || "admin@empresa.com"

if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY")
  process.exit(1)
}
if (!password || password.length < 12) {
  console.error("Define ADMIN_PASSWORD con al menos 12 caracteres")
  process.exit(1)
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const password_hash = await bcrypt.hash(password, 12)

const { data: existing } = await supabase.from("usuarios_sistema").select("id").eq("username", username).maybeSingle()

let userId = existing?.id
if (userId) {
  const { error } = await supabase.from("usuarios_sistema").update({ password_hash, activo: true }).eq("id", userId)
  if (error) throw error
  console.log(`Contraseña de '${username}' actualizada`)
} else {
  const { data, error } = await supabase
    .from("usuarios_sistema")
    .insert({ username, email, password_hash, nombre: "Administrador", apellidos: "Sistema", activo: true })
    .select("id")
    .single()
  if (error) throw error
  userId = data.id
  console.log(`Usuario '${username}' creado`)
}

const { data: rol } = await supabase.from("roles").select("id").eq("nombre", "admin").maybeSingle()
if (rol) {
  await supabase.from("usuarios_sistema_roles").upsert({ usuario_id: userId, rol_id: rol.id })
  console.log("Rol admin asignado")
} else {
  console.warn("No existe el rol 'admin' en la tabla roles; ejecuta antes los scripts SQL")
}

import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const password = searchParams.get("password") || "admin123"
  const autoUpdate = searchParams.get("update") === "true"
  
  const hash = await bcrypt.hash(password, 10)
  
  let updateResult = null
  if (autoUpdate) {
    const supabase = createAdminClient()
    if (supabase) {
      const { data, error } = await supabase
        .from("usuarios_sistema")
        .update({ password_hash: hash })
        .eq("username", "admin")
        .select()
      
      updateResult = { data, error }
    }
  }
  
  return NextResponse.json({
    password,
    hash,
    sql: `UPDATE usuarios_sistema SET password_hash = '${hash}' WHERE username = 'admin';`,
    updateResult,
    instructions: "Visita ?update=true para actualizar automáticamente en la BD"
  })
}

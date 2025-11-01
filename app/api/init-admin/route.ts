import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { createAdminClient } from "@/lib/supabase/server"

/**
 * Endpoint para inicializar el usuario admin con hash correcto
 * Visitar: GET /api/init-admin
 */
export async function GET() {
  try {
    const supabase = createAdminClient()
    if (!supabase) {
      return NextResponse.json({ error: "Supabase no disponible" }, { status: 500 })
    }

    // Generar hash correcto con el bcrypt de esta app
    const password = "admin123"
    const hash = await bcrypt.hash(password, 10)

    console.log("[init-admin] Hash generado:", hash)

    // Actualizar el usuario admin
    const { data, error } = await supabase
      .from("usuarios_sistema")
      .update({ password_hash: hash })
      .eq("username", "admin")
      .select()

    if (error) {
      console.error("[init-admin] Error al actualizar:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    console.log("[init-admin] Usuario actualizado:", data)

    return NextResponse.json({
      success: true,
      message: "Usuario admin inicializado correctamente",
      username: "admin",
      password: "admin123",
      hash: hash
    })
  } catch (error: any) {
    console.error("[init-admin] Error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

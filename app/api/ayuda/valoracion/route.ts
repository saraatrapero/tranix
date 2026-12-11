import { NextRequest, NextResponse } from "next/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"

/** Guarda 👍/👎 sobre una respuesta del bot, para que un admin revise qué mejorar. */
export async function POST(request: NextRequest) {
  const usuario = await getUsuarioActual()
  if (!usuario) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const b = await request.json()
    if (b?.valoracion !== "util" && b?.valoracion !== "no_util") {
      return NextResponse.json({ error: "Valoración no válida" }, { status: 400 })
    }
    const supabase = createAdminClient()
    if (!supabase) return NextResponse.json({ ok: false })
    const { error } = await supabase.from("ayuda_conocimiento").insert({
      tipo: "feedback",
      pregunta: String(b.pregunta ?? "").slice(0, 1000),
      respuesta: String(b.respuesta ?? "").slice(0, 2000),
      valoracion: b.valoracion,
      usuario: usuario.username,
    })
    return NextResponse.json({ ok: !error })
  } catch {
    return NextResponse.json({ error: "Petición no válida" }, { status: 400 })
  }
}

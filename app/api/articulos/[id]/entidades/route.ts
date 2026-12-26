import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")
    const articuloId = (await params).id

    const { data, error } = await supabase
      .from("entidades_articulos")
      .select("*")
      .eq("articulo_id", articuloId)
      .order("codigo_unico")

    if (error) {
      registrarErrorServidor("[API] Error obteniendo entidades:", error)
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true, data })
  } catch (error) {
    registrarErrorServidor("[API] Error:", error)
    return NextResponse.json(
      { success: false, error: "Error interno del servidor" },
      { status: 500 }
    )
  }
}

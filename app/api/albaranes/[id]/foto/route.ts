import { verificarTokenFirma } from "@/lib/session"
import { tienePermiso } from "@/lib/auth-helpers"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: albaranId } = await params

  // Solo con el token del enlace de firma o con sesión de facturación
  const tokenFirma = request.headers.get("x-firma-token")
  if (!(await verificarTokenFirma(albaranId, tokenFirma)) && !(await tienePermiso("facturacion", "ver"))) {
    return NextResponse.json({ error: "Enlace de firma no válido" }, { status: 401 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get("photo") as File

    if (!file) {
      return NextResponse.json({ error: "No se proporcionó archivo" }, { status: 400 })
    }

    // Validar tipo de archivo
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "El archivo debe ser una imagen" }, { status: 400 })
    }

    // Validar tamaño (máximo 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "La imagen no puede superar 5MB" }, { status: 400 })
    }

    const supabase = createAdminClient()
    if (!supabase) {
      return NextResponse.json({ error: "Error de configuración" }, { status: 500 })
    }

    // Generar nombre único para el archivo
    const timestamp = Date.now()
    const extension = file.name.split(".").pop()
    const fileName = `albaranes/${albaranId}_${timestamp}.${extension}`

    // Convertir File a ArrayBuffer
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Subir imagen al storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("imagenes")
      .upload(fileName, buffer, {
        contentType: file.type,
        upsert: false,
      })

    if (uploadError) {
      console.error("[Upload Foto] Error subiendo archivo:", uploadError)
      return NextResponse.json({ error: "Error al subir la imagen" }, { status: 500 })
    }

    // Obtener URL pública
    const { data: urlData } = supabase.storage
      .from("imagenes")
      .getPublicUrl(fileName)

    const publicUrl = urlData.publicUrl

    // Actualizar albarán con la foto
    const { error: updateError } = await supabase
      .from("albaranes")
      .update({
        foto_entrega: publicUrl,
        foto_fecha: new Date().toISOString(),
      })
      .eq("id", albaranId)

    if (updateError) {
      console.error("[Upload Foto] Error actualizando albarán:", updateError)
      
      // Intentar eliminar la foto subida si falla la actualización
      await supabase.storage.from("imagenes").remove([fileName])
      
      return NextResponse.json({ error: "Error al guardar la foto en el albarán" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      message: "Foto subida correctamente",
    })
  } catch (error: any) {
    console.error("[Upload Foto] Error:", error)
    return NextResponse.json(
      { error: error.message || "Error al procesar la foto" },
      { status: 500 }
    )
  }
}

// Eliminar foto de albarán
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: albaranId } = await params

  try {
    const supabase = createAdminClient()
    if (!supabase) {
      return NextResponse.json({ error: "Error de configuración" }, { status: 500 })
    }

    // Obtener URL de la foto actual
    const { data: albaran, error: fetchError } = await supabase
      .from("albaranes")
      .select("foto_entrega")
      .eq("id", albaranId)
      .single()

    if (fetchError || !albaran?.foto_entrega) {
      return NextResponse.json({ error: "No hay foto para eliminar" }, { status: 404 })
    }

    // Extraer path del storage
    const fotoUrl = albaran.foto_entrega
    if (fotoUrl.includes("/storage/v1/object/public/imagenes/")) {
      const fotoPath = fotoUrl.split("/imagenes/")[1]
      
      // Eliminar del storage
      const { error: deleteError } = await supabase.storage
        .from("imagenes")
        .remove([fotoPath])

      if (deleteError) {
        console.error("[Delete Foto] Error eliminando del storage:", deleteError)
      }
    }

    // Limpiar referencia en la BD
    const { error: updateError } = await supabase
      .from("albaranes")
      .update({
        foto_entrega: null,
        foto_fecha: null,
      })
      .eq("id", albaranId)

    if (updateError) {
      return NextResponse.json({ error: "Error al eliminar referencia de la foto" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: "Foto eliminada correctamente",
    })
  } catch (error: any) {
    console.error("[Delete Foto] Error:", error)
    return NextResponse.json(
      { error: error.message || "Error al eliminar la foto" },
      { status: 500 }
    )
  }
}

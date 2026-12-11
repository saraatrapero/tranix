"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"

export async function uploadImage(formData: FormData) {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")

    const file = formData.get("file") as File
    if (!file) {
      return { success: false, error: "No se proporcionó archivo" }
    }

    if (!file.type?.startsWith("image/")) return { success: false, error: "Solo se admiten imágenes" }
    if (file.size > 10 * 1024 * 1024) return { success: false, error: "La imagen supera 10 MB" }

    console.log("[v0] Subiendo imagen:", file.name, "Tamaño:", file.size)

    // Generar nombre único para el archivo
    const fileExt = file.name.split(".").pop()
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`
    const filePath = `articulos/${fileName}`

    // Subir archivo a Supabase Storage
    const { data, error } = await supabase.storage.from("imagenes").upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    })

    if (error) {
      console.error("[v0] Error subiendo imagen a Supabase Storage:", error)
      return { success: false, error: error.message }
    }

    console.log("[v0] Imagen subida exitosamente:", data)

    // Obtener URL pública
    const {
      data: { publicUrl },
    } = supabase.storage.from("imagenes").getPublicUrl(filePath)

    console.log("[v0] URL pública generada:", publicUrl)

    return { success: true, url: publicUrl, path: filePath }
  } catch (error: any) {
    console.error("[v0] Error en uploadImage:", error)
    return { success: false, error: error.message || "Error al subir imagen" }
  }
}

export async function deleteImage(path: string) {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")

    const { error } = await supabase.storage.from("imagenes").remove([path])

    if (error) {
      console.error("[v0] Error eliminando imagen:", error)
      return { success: false, error: error.message }
    }

    return { success: true }
  } catch (error: any) {
    console.error("[v0] Error en deleteImage:", error)
    return { success: false, error: error.message || "Error al eliminar imagen" }
  }
}

/**
 * Búsqueda gratuita de fotos de stock en Pixabay (https://pixabay.com/api/docs/).
 * Variable: PIXABAY_API_KEY (gratuita). Las fotos son orientativas, no del artículo real.
 */
export interface ImagenStock {
  id: number
  miniatura: string
  url: string
  autor: string
  enlace: string
}

export async function buscarImagenesStock(
  consulta: string,
): Promise<{ success: boolean; data?: ImagenStock[]; error?: string }> {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const key = process.env.PIXABAY_API_KEY
  if (!key) return { success: false, error: "Falta la variable PIXABAY_API_KEY (es gratuita en pixabay.com/api/docs)" }
  const q = (consulta || "").trim().slice(0, 100)
  if (q.length < 2) return { success: false, error: "Escribe qué buscar" }
  try {
    const res = await fetch(
      `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&per_page=12&lang=es&safesearch=true`,
      { signal: AbortSignal.timeout(15000) },
    )
    if (!res.ok) return { success: false, error: `Pixabay respondió ${res.status}` }
    const json = await res.json()
    const data: ImagenStock[] = (json?.hits || [])
      .filter((p: any) => typeof p.webformatURL === "string")
      .map((p: any) => ({
        id: p.id,
        miniatura: p.webformatURL,
        url: p.largeImageURL || p.webformatURL,
        autor: p.user,
        enlace: p.pageURL,
      }))
    return { success: true, data }
  } catch {
    return { success: false, error: "No se pudo conectar con Pixabay" }
  }
}

/** Descarga una foto elegida (solo de Pixabay) y la guarda en tu almacenamiento. */
export async function importarImagenStock(url: string): Promise<{ success: boolean; url?: string; error?: string }> {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return { success: false, error: "URL no válida" }
  }
  if (u.protocol !== "https:" || u.hostname !== "pixabay.com" && !u.hostname.endsWith(".pixabay.com")) return { success: false, error: "Origen de imagen no permitido" }
  try {
    const res = await fetch(u.toString(), { signal: AbortSignal.timeout(20000) })
    if (!res.ok) return { success: false, error: "No se pudo descargar la imagen" }
    const tipo = res.headers.get("content-type") || "image/jpeg"
    if (!tipo.startsWith("image/")) return { success: false, error: "El archivo no es una imagen" }
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 10 * 1024 * 1024) return { success: false, error: "La imagen supera 10 MB" }
    const supabase = createAdminClient()
    if (!supabase) return { success: false, error: "Supabase no configurado" }
    const ext = tipo.includes("png") ? "png" : "jpg"
    const filePath = `articulos/${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`
    const { error } = await supabase.storage.from("imagenes").upload(filePath, buf, { contentType: tipo, cacheControl: "3600", upsert: false })
    if (error) return { success: false, error: error.message }
    const { data } = supabase.storage.from("imagenes").getPublicUrl(filePath)
    return { success: true, url: data.publicUrl }
  } catch {
    return { success: false, error: "Error al importar la imagen" }
  }
}

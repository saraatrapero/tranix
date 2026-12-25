"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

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

    logger.log("[v0] Subiendo imagen:", file.name, "Tamaño:", file.size)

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
      registrarErrorServidor("[v0] Error subiendo imagen a Supabase Storage:", error)
      return { success: false, error: error.message }
    }

    logger.log("[v0] Imagen subida exitosamente:", data)

    // Obtener URL pública
    const {
      data: { publicUrl },
    } = supabase.storage.from("imagenes").getPublicUrl(filePath)

    logger.log("[v0] URL pública generada:", publicUrl)

    return { success: true, url: publicUrl, path: filePath }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error en uploadImage:", error)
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
      registrarErrorServidor("[v0] Error eliminando imagen:", error)
      return { success: false, error: error.message }
    }

    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error en deleteImage:", error)
    return { success: false, error: error.message || "Error al eliminar imagen" }
  }
}

/**
 * Búsqueda gratuita de fotos de stock (Pexels, Pixabay y Openverse). Ver lib/fotos-stock.ts.
 * Variables opcionales: PIXABAY_API_KEY, UNSPLASH_ACCESS_KEY, PEXELS_API_KEY. Las fotos son orientativas.
 */
export interface ImagenStock {
  id: number | string
  miniatura: string
  url: string
  autor: string
  enlace: string
  fuente?: string
}

export async function buscarImagenesStock(
  consulta: string,
): Promise<{ success: boolean; data?: ImagenStock[]; error?: string }> {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const q = (consulta || "").trim().slice(0, 100)
  if (q.length < 2) return { success: false, error: "Escribe qué buscar" }
  const { buscarFotosStock } = await import("@/lib/fotos-stock")
  const { fotos, sinProveedores } = await buscarFotosStock(q, 12)
  if (sinProveedores) {
    return { success: false, error: "No hay resultados y no hay ninguna clave de fotos configurada (PIXABAY_API_KEY o UNSPLASH_ACCESS_KEY)" }
  }
  return { success: true, data: fotos }
}

/** Descarga una foto elegida (solo de proveedores permitidos) y la guarda en tu almacenamiento. */
export async function importarImagenStock(url: string): Promise<{ success: boolean; url?: string; error?: string }> {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return { success: false, error: "URL no válida" }
  }
  const { origenPermitido } = await import("@/lib/fotos-stock")
  if (u.protocol !== "https:" || !origenPermitido(u.hostname)) return { success: false, error: "Origen de imagen no permitido" }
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

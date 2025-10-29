"use server"

import { createServerClient, createAdminClient, shouldUseSupabase, isTableNotFoundError } from "@/lib/supabase/server"
import { mockStore } from "@/lib/mock-data-store"
import { revalidatePath } from "next/cache"

// ... (la función getArticulos no cambia) ...
export async function getArticulos(filters?: { categoria?: string; estado?: string; search?: string }) {
  if (!shouldUseSupabase()) {
    let articulos = mockStore.getArticulos()

    if (filters?.search) {
      const searchLower = filters.search.toLowerCase()
      articulos = articulos.filter(
        (a) =>
          a.nombre.toLowerCase().includes(searchLower) ||
          a.descripcion.toLowerCase().includes(searchLower) ||
          a.codigo.toLowerCase().includes(searchLower),
      )
    }

    if (filters?.categoria && filters.categoria !== "todas") {
      articulos = articulos.filter((a) => a.categoria === filters.categoria)
    }

    return { success: true, data: articulos }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: true, data: mockStore.getArticulos() }
  }

  try {
    let query = supabase.from("articulos").select("*").order("created_at", { ascending: false })

    if (filters?.categoria && filters.categoria !== "todas") {
      query = query.eq("categoria", filters.categoria)
    }

    if (filters?.search) {
      query = query.or(`nombre.ilike.%${filters.search}%,descripcion.ilike.%${filters.search}%`)
    }

    const { data, error } = await query

    if (error) {
      if (isTableNotFoundError(error)) {
        return { success: true, data: mockStore.getArticulos() }
      }
      console.error("[v0] Error obteniendo artículos:", error)
      return { success: true, data: mockStore.getArticulos() }
    }

    return { success: true, data: data || [] }
  } catch (error) {
    return { success: true, data: mockStore.getArticulos() }
  }
}

export async function createArticulo(formData: {
  nombre: string
  descripcion: string
  categoria: string
  precio_alquiler: number
  cantidad_total: number
  estado: string
  imagen_url?: string
  imagenes?: string[]
  coste_compra?: number
  fecha_compra?: string
  proveedor?: string
  entidades?: string[]
  prefijo?: string
}) {
  if (!shouldUseSupabase()) {
    const newArticulo = mockStore.addArticulo({
      codigo: `ART-${Date.now()}`,
      nombre: formData.nombre,
      categoria: formData.categoria,
      descripcion: formData.descripcion,
      precio_dia: formData.precio_alquiler,
      stock_total: formData.cantidad_total,
      stock_disponible: formData.cantidad_total,
      imagenes: formData.imagenes || (formData.imagen_url ? [formData.imagen_url] : []),
    })
    revalidatePath("/articulos")
    return { success: true, data: newArticulo }
  }

  const adminClient = createAdminClient()

  try {
    const prefijoArticulo = formData.prefijo?.trim().substring(0, 4) || "ART"
    const codigoArticulo = `${prefijoArticulo.toUpperCase()}-${Date.now().toString().slice(-5)}`

    const articuloData = {
      codigo: codigoArticulo,
      nombre: formData.nombre,
      descripcion: formData.descripcion,
      categoria: formData.categoria,
      precio_por_dia: formData.precio_alquiler,
      cantidad_total: formData.cantidad_total,
      imagen_url: formData.imagen_url || (formData.imagenes && formData.imagenes.length > 0 ? formData.imagenes[0] : null),
      imagenes: formData.imagenes || [],
      coste_compra: formData.coste_compra,
      fecha_compra: formData.fecha_compra,
      proveedor: formData.proveedor,
      activo: true,
    }

    const { data: articulo, error: articuloError } = await adminClient
      .from("articulos")
      .insert([articuloData])
      .select()
      .single()

    if (articuloError) throw articuloError

    if (formData.entidades && formData.entidades.length > 0) {
      const entidadesData = formData.entidades.map((codigo) => ({
        articulo_id: articulo.id,
        codigo_unico: codigo,
        estado: "disponible",
        ubicacion: null,
        notas: null,
      }))

      const { error: entidadesError } = await adminClient.from("entidades_articulos").insert(entidadesData)

      if (entidadesError) {
        console.error("[v0] Error creando entidades:", entidadesError)
        throw entidadesError
      }
    }

    revalidatePath("/articulos")
    return { success: true, data: articulo }
  } catch (error: any) {
    console.error("[v0] Error creando artículo:", error)
    return { success: false, error: error.message || "Error al crear artículo" }
  }
}

// ... (resto de funciones: updateArticulo, deleteArticulo, etc. no cambian) ...
export async function updateArticulo(
  id: string,
  formData: {
    nombre?: string
    descripcion?: string
    categoria?: string
    precio_alquiler?: number
    cantidad_total?: number
    estado?: string
    imagen_url?: string
    imagenes?: string[]
    coste_compra?: number
    fecha_compra?: string
    proveedor?: string
    entidades?: string[]
  },
) {
  if (!shouldUseSupabase()) {
    const updated = mockStore.updateArticulo(id, {
      nombre: formData.nombre,
      categoria: formData.categoria,
      descripcion: formData.descripcion,
      precio_dia: formData.precio_alquiler,
      stock_total: formData.cantidad_total,
      stock_disponible: formData.cantidad_total,
      imagenes: formData.imagenes || (formData.imagen_url ? [formData.imagen_url] : undefined),
    })
    revalidatePath("/articulos")
    return { success: true, data: updated }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Primero obtener el artículo actual para preservar las imágenes si no se proporcionan nuevas
    const { data: articuloActual } = await adminClient
      .from("articulos")
      .select("*")
      .eq("id", id)
      .single()

    const updateData: any = {}
    
    if (formData.nombre !== undefined) updateData.nombre = formData.nombre
    if (formData.descripcion !== undefined) updateData.descripcion = formData.descripcion
    if (formData.categoria !== undefined) updateData.categoria = formData.categoria
    if (formData.precio_alquiler !== undefined) updateData.precio_por_dia = formData.precio_alquiler
    if (formData.cantidad_total !== undefined) updateData.cantidad_total = formData.cantidad_total
    if (formData.coste_compra !== undefined) updateData.coste_compra = formData.coste_compra
    if (formData.fecha_compra !== undefined) updateData.fecha_compra = formData.fecha_compra
    if (formData.proveedor !== undefined) updateData.proveedor = formData.proveedor
    
    // Manejar imágenes: usar las nuevas si existen, si no, preservar las antiguas
    if (formData.imagenes !== undefined && formData.imagenes.length > 0) {
      updateData.imagenes = formData.imagenes
      updateData.imagen_url = formData.imagenes[0]
    } else if (formData.imagen_url !== undefined) {
      updateData.imagen_url = formData.imagen_url
      // Si solo hay imagen_url pero no array de imagenes, preservar el array anterior si existe
      if (!formData.imagenes && articuloActual?.imagenes) {
        updateData.imagenes = articuloActual.imagenes
      }
    }
    // Si no se proporcionan ni imagenes ni imagen_url, no tocar estos campos (se preservan los existentes)

    const { data, error } = await adminClient
      .from("articulos")
      .update(updateData)
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    revalidatePath("/articulos")
    return { success: true, data }
  } catch (error: any) {
    console.error("[v0] Error actualizando artículo:", error)
    return { success: false, error: error.message || "Error al actualizar artículo" }
  }
}

export async function deleteArticulo(id: string) {
  if (!shouldUseSupabase()) {
    mockStore.deleteArticulo(id)
    revalidatePath("/articulos")
    return { success: true }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { error } = await supabase.from("articulos").delete().eq("id", id)

    if (error) throw error

    revalidatePath("/articulos")
    return { success: true }
  } catch (error) {
    console.error("[v0] Error eliminando artículo:", error)
    return { success: false, error: "Error al eliminar artículo" }
  }
}

export async function getArticuloById(id: string) {
  if (!shouldUseSupabase()) {
    const articulo = mockStore.getArticulo(id)
    return { success: true, data: articulo }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase.from("articulos").select("*").eq("id", id).single()

    if (error) throw error

    return { success: true, data }
  } catch (error) {
    console.error("[v0] Error obteniendo artículo:", error)
    return { success: false, error: "Error al obtener artículo" }
  }
}

export async function getHistorialArticulo(articuloId: string) {
  // Route Match: /articulos/[id]/historial
  if (!shouldUseSupabase()) {
    return { success: true, data: [] }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("historial_articulos")
      .select(`
        *,
        pedidos:pedido_id (
          numero_pedido,
          fecha_pedido,
          fecha_entrega,
          fecha_devolucion
        )
      `)
      .eq("articulo_id", articuloId)
      .order("fecha_inicio", { ascending: false })

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error) {
    console.error("[v0] Error obteniendo historial:", error)
    return { success: false, data: [], error: "Error al obtener historial" }
  }
}

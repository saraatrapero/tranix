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
    // Generar código único para el artículo
    const prefijo = formData.prefijo || 'ART'
    const timestamp = Date.now().toString().slice(-6) // Últimos 6 dígitos del timestamp
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0')
    const codigo = `${prefijo}-${timestamp}${random}`

    // Estructura que coincide con la tabla articulos real
    const articuloData: any = {
      codigo: codigo, // REQUERIDO: código único generado
      nombre: formData.nombre,
      descripcion: formData.descripcion,
      categoria: formData.categoria, // Guardar como string directamente
      cantidad_total: formData.cantidad_total || 1,
      stock_total: formData.cantidad_total || 1, // Alias para compatibilidad
      stock_disponible: formData.cantidad_total || 1, // Inicialmente todo disponible
      precio_dia: formData.precio_alquiler || 0, // Columna real en BD
      precio_por_dia: formData.precio_alquiler || 0, // Por si acaso también existe
      tipo_precio: 'dia',
      activo: true,
    }

    // Agregar imagen principal solo si la columna existe
    // TODO: Ejecutar scripts/15-add-imagen-url-to-articulos.sql para agregar la columna
    if (formData.imagen_url) {
      articuloData.imagen_url = formData.imagen_url
    } else if (formData.imagenes && formData.imagenes.length > 0) {
      articuloData.imagen_url = formData.imagenes[0]
    }

    console.log("[v0] Creando artículo con datos:", articuloData)

    let articulo
    let articuloError
    
    // Intentar con imagen_url
    const result = await adminClient
      .from("articulos")
      .insert([articuloData])
      .select("id, codigo, nombre, descripcion, categoria, stock_total, stock_disponible, precio_dia, activo, created_at, updated_at")
      .single()
    
    articulo = result.data
    articuloError = result.error

    // Si falla por columna imagen_url faltante, reintentar sin ella
    if (articuloError && articuloError.code === 'PGRST204' && articuloError.message?.includes('imagen_url')) {
      console.warn("[v0] Columna imagen_url no existe, reintentando sin ella...")
      const { imagen_url, ...dataWithoutImage } = articuloData
      
      const retry = await adminClient
        .from("articulos")
        .insert([dataWithoutImage])
        .select("id, codigo, nombre, descripcion, categoria, stock_total, stock_disponible, precio_dia, activo, created_at, updated_at")
        .single()
      
      articulo = retry.data
      articuloError = retry.error
    }

    if (articuloError) {
      console.error("[v0] Error detallado:", articuloError)
      throw articuloError
    }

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
    // Primero obtener el artículo actual para preservar la imagen
    const { data: articuloActual, error: fetchError } = await adminClient
      .from("articulos")
      .select("*")
      .eq("id", id)
      .single()

    if (fetchError) {
      console.error("[v0] Error obteniendo artículo:", fetchError)
      throw fetchError
    }

    const updateData: any = {}
    
    // Campos básicos
    if (formData.nombre !== undefined) updateData.nombre = formData.nombre
    if (formData.descripcion !== undefined) updateData.descripcion = formData.descripcion
    if (formData.categoria !== undefined) updateData.categoria = formData.categoria // Guardar como string
    if (formData.precio_alquiler !== undefined) updateData.precio_por_dia = formData.precio_alquiler
    if (formData.cantidad_total !== undefined) updateData.cantidad_total = formData.cantidad_total
    
    // Imagen: solo actualizar si hay una nueva, si no, preservar la existente
    if (formData.imagen_url !== undefined && formData.imagen_url !== null && formData.imagen_url !== '') {
      updateData.imagen_url = formData.imagen_url
    } else if (formData.imagenes !== undefined && formData.imagenes.length > 0) {
      updateData.imagen_url = formData.imagenes[0]
    }
    // Si no se proporciona imagen, NO incluir imagen_url en updateData (se preserva la existente)

    console.log("[v0] Actualizando artículo con datos:", updateData)
    console.log("[v0] Artículo actual:", articuloActual)

    const { data, error } = await adminClient
      .from("articulos")
      .update(updateData)
      .eq("id", id)
      .select()
      .single()

    if (error) {
      console.error("[v0] Error en update:", error)
      throw error
    }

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
    // Primero intentamos obtener el historial con la relación de pedidos
    let { data, error } = await supabase
      .from("historial_articulos")
      .select("*")
      .eq("articulo_id", articuloId)
      .order("fecha_evento", { ascending: false })

    if (error) throw error

    // Si hay datos y tienen pedido_id, intentamos obtener los datos del pedido por separado
    if (data && data.length > 0) {
      const pedidosIds = data
        .filter((h: any) => h.pedido_id)
        .map((h: any) => h.pedido_id)
      
      if (pedidosIds.length > 0) {
        const { data: pedidosData } = await supabase
          .from("pedidos")
          .select("id, numero_pedido, fecha_pedido, fecha_entrega, fecha_devolucion")
          .in("id", pedidosIds)
        
        // Mapear los datos de pedidos al historial
        if (pedidosData) {
          data = data.map((h: any) => {
            if (h.pedido_id) {
              const pedido = pedidosData.find((p: any) => p.id === h.pedido_id)
              if (pedido) {
                return { ...h, pedidos: pedido }
              }
            }
            return h
          })
        }
      }
    }

    return { success: true, data: data || [] }
  } catch (error) {
    console.error("[v0] Error obteniendo historial:", error)
    return { success: false, data: [], error: "Error al obtener historial" }
  }
}

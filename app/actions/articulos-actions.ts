"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { createServerClient, createAdminClient, shouldUseSupabase, isTableNotFoundError } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { mockStore } from "@/lib/mock-data-store"
import { revalidatePath } from "next/cache"
import { leerPaginado } from "@/lib/leer-paginado"

// ... (la función getArticulos no cambia) ...
export async function getArticulos(filters?: { categoria?: string; estado?: string; search?: string }) {
  const __auth = await exigirModulo(["articulos", "reservas", "pedidos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  logger.log("[getArticulos] Iniciando - shouldUseSupabase:", shouldUseSupabase())
  
  if (!shouldUseSupabase()) {
    let articulos = mockStore.getArticulos()
    logger.log("[getArticulos] Usando mock store, artículos:", articulos.length)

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
      registrarErrorServidor("[v0] Error obteniendo artículos:", error)
      return { success: true, data: mockStore.getArticulos() }
    }

    // Los que se han unificado en otro artículo ya no se usan (scripts/78-unificar-articulos.sql)
    return { success: true, data: (data || []).filter((a: any) => !a.unificado_en) }
  } catch (error) {
    return { success: true, data: mockStore.getArticulos() }
  }
}

/**
 * Todos los artículos para elegirlos en una reserva o pedido. Lee por páginas
 * (getArticulos se queda en los 1.000 más recientes) y devuelve solo lo que usa
 * el selector, para que la respuesta no pese.
 */
export async function getArticulosParaSelector(): Promise<{ success: boolean; error?: string; data: any[] }> {
  const __auth = await exigirModulo(["articulos", "reservas", "pedidos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }

  const supabase = shouldUseSupabase() ? createServerClient() : null
  try {
    const filas: any[] = supabase
      ? await leerPaginado<any>((desde, hasta) =>
          supabase
            .from("articulos")
            .select("*")
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .range(desde, hasta),
        )
      : mockStore.getArticulos()
    return {
      success: true,
      data: filas.filter((a) => !a.unificado_en).map((a) => ({
        id: a.id,
        codigo: a.codigo,
        nombre: a.nombre,
        categoria: a.categoria_string || a.categoria,
        precio_dia: a.precio_dia,
        precio_por_dia: a.precio_por_dia,
        precio_alquiler: a.precio_alquiler,
        precios: a.precios,
        tipo_precio: a.tipo_precio,
        cantidad_total: a.cantidad_total,
        stock_disponible: a.stock_disponible,
      })),
    }
  } catch (error: any) {
    console.error("[getArticulosParaSelector] Error:", error)
    return { success: false, error: "No se han podido cargar los artículos", data: [] }
  }
}

export async function createArticulo(formData: {
  nombre: string
  descripcion: string
  categoria: string
  precio_dia: number
  precios?: any
  cantidad_total: number
  estado: string
  imagen_url?: string
  imagenes?: string[]
  coste_compra?: number
  fecha_compra?: string
  proveedor?: string
  entidades?: string[]
  prefijo?: string
  conceptos_compra?: Array<{id: string, concepto: string, coste: number}>
  coste_total?: number
}) {
  const __auth = await exigirModulo("articulos", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const newArticulo = mockStore.addArticulo({
      codigo: `ART-${Date.now()}`,
      nombre: formData.nombre,
      categoria: formData.categoria,
      descripcion: formData.descripcion,
      precio_dia: formData.precio_dia,
      stock_total: formData.cantidad_total,
      stock_disponible: formData.cantidad_total,
      imagenes: formData.imagenes || (formData.imagen_url ? [formData.imagen_url] : []),
      precios: (formData as any).precios,
    })
    revalidatePath("/articulos")
    return { success: true, data: newArticulo }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "Supabase no configurado" }
  }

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
      precio_dia: formData.precio_dia || 0, // Columna real en BD
      precios: formData.precios || null, // NUEVO: Guardar objeto completo de precios
      tipo_precio: 'dia',
      activo: true,
    }

    // Campos de compra
    if (formData.coste_compra !== undefined) articuloData.coste_compra = formData.coste_compra
    if (formData.fecha_compra !== undefined) articuloData.fecha_compra = formData.fecha_compra
    if (formData.proveedor !== undefined) articuloData.proveedor = formData.proveedor
    if (formData.conceptos_compra !== undefined) articuloData.conceptos_compra = formData.conceptos_compra
    if (formData.coste_total !== undefined) articuloData.coste_total = formData.coste_total

    // La tabla real usa 'imagenes' (array) en lugar de 'imagen_url' (string)
    if (formData.imagenes && formData.imagenes.length > 0) {
      articuloData.imagenes = formData.imagenes // Array de URLs
    } else if (formData.imagen_url) {
      articuloData.imagenes = [formData.imagen_url] // Convertir a array
    }

    logger.log("[v0] Creando artículo con datos:", articuloData)

    const { data: articulo, error: articuloError } = await adminClient
      .from("articulos")
      .insert([articuloData])
      .select("id, codigo, nombre, descripcion, categoria, stock_total, stock_disponible, precio_dia, activo, imagenes, created_at, updated_at")
      .single()

    if (articuloError) {
      registrarErrorServidor("[v0] Error detallado al crear artículo:", articuloError)
      throw articuloError
    }

    logger.log("[v0] Artículo creado exitosamente:", articulo)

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
        registrarErrorServidor("[v0] Error creando entidades:", entidadesError)
        throw entidadesError
      }
      logger.log("[v0] Entidades creadas exitosamente")
    }

    logger.log("[v0] Revalidando path /articulos")
    revalidatePath("/articulos")
    logger.log("[v0] Retornando resultado exitoso")
    return { success: true, data: articulo }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error creando artículo:", error)
    return { success: false, error: error.message || "Error al crear artículo" }
  }
}

export interface FilaImportArticulo {
  nombre: string
  categoria?: string
  cantidad?: number
  precio_dia?: number
  estado?: string
  descripcion?: string
}

/**
 * Importa artículos desde filas ya parseadas (CSV). Crea uno por fila y devuelve
 * cuántos se crearon y los errores por fila (número de fila del archivo, empezando en 2).
 */
export async function importarArticulos(rows: FilaImportArticulo[]) {
  const __auth = await exigirModulo("articulos", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!Array.isArray(rows) || rows.length === 0) {
    return { success: false, error: "El archivo no contiene filas" }
  }
  if (rows.length > 500) {
    return { success: false, error: "Máximo 500 artículos por importación" }
  }

  const slug = (t: string) =>
    t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")

  // Mapa nombre de categoría -> valor guardado en articulos.categoria
  const mapaCategorias = new Map<string, string>()
  if (shouldUseSupabase()) {
    const admin = createAdminClient()
    if (admin) {
      const { data } = await admin.from("categorias_articulos").select("nombre, valor")
      for (const c of data || []) {
        mapaCategorias.set(String(c.nombre).toLowerCase().trim(), c.valor)
        mapaCategorias.set(String(c.valor).toLowerCase().trim(), c.valor)
      }
    }
  }

  let creados = 0
  const errores: { fila: number; error: string }[] = []

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const fila = i + 2
    const nombre = (r.nombre || "").trim()
    if (!nombre) {
      errores.push({ fila, error: "Falta el nombre" })
      continue
    }
    const catTexto = (r.categoria || "").trim()
    const categoria = mapaCategorias.get(catTexto.toLowerCase()) || (catTexto ? slug(catTexto) : "")
    const cantidad = Number.isFinite(r.cantidad) && (r.cantidad as number) > 0 ? Math.floor(r.cantidad as number) : 1
    const precio = Number.isFinite(r.precio_dia) && (r.precio_dia as number) >= 0 ? (r.precio_dia as number) : 0

    const res: any = await createArticulo({
      nombre,
      descripcion: (r.descripcion || "").trim(),
      categoria,
      precio_dia: precio,
      cantidad_total: cantidad,
      estado: (r.estado || "activo").trim().toLowerCase(),
    })
    if (res?.success) creados++
    else errores.push({ fila, error: res?.error || "Error desconocido" })
  }

  revalidatePath("/articulos")
  return { success: creados > 0, creados, errores, total: rows.length }
}

// ... (resto de funciones: updateArticulo, deleteArticulo, etc. no cambian) ...
export async function updateArticulo(
  id: string,
  formData: {
    nombre?: string
    descripcion?: string
    categoria?: string
    precio_dia?: number
    precios?: any
    cantidad_total?: number
    estado?: string
    imagen_url?: string
    imagenes?: string[]
    coste_compra?: number
    fecha_compra?: string
    proveedor?: string
    entidades?: string[]
    conceptos_compra?: Array<{id: string, concepto: string, coste: number}>
    coste_total?: number
  },
) {
  const __auth = await exigirModulo("articulos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const updated = mockStore.updateArticulo(id, {
      nombre: formData.nombre,
      categoria: formData.categoria,
      descripcion: formData.descripcion,
      precio_dia: formData.precio_dia,
      precios: (formData as any).precios,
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
      registrarErrorServidor("[v0] Error obteniendo artículo:", fetchError)
      throw fetchError
    }

    const updateData: any = {}
    
    // Campos básicos
    if (formData.nombre !== undefined) updateData.nombre = formData.nombre
    if (formData.descripcion !== undefined) updateData.descripcion = formData.descripcion
    if (formData.categoria !== undefined) updateData.categoria = formData.categoria // Guardar como string
    if (formData.precio_dia !== undefined) updateData.precio_dia = formData.precio_dia
    if (formData.precios !== undefined) updateData.precios = formData.precios
    if (formData.cantidad_total !== undefined) updateData.cantidad_total = formData.cantidad_total
    
    // Campos de compra
    if (formData.coste_compra !== undefined) updateData.coste_compra = formData.coste_compra
    if (formData.fecha_compra !== undefined) updateData.fecha_compra = formData.fecha_compra
    if (formData.proveedor !== undefined) updateData.proveedor = formData.proveedor
    if (formData.conceptos_compra !== undefined) updateData.conceptos_compra = formData.conceptos_compra
    if (formData.coste_total !== undefined) updateData.coste_total = formData.coste_total
    
    // Imágenes: actualizar el array 'imagenes' si se proporcionan nuevas
    if (formData.imagenes !== undefined && formData.imagenes.length > 0) {
      updateData.imagenes = formData.imagenes
      logger.log("[updateArticulo] Actualizando imágenes:", formData.imagenes)
    } else if (formData.imagen_url !== undefined && formData.imagen_url !== null && formData.imagen_url !== '') {
      // Si solo hay imagen_url, convertir a array
      updateData.imagenes = [formData.imagen_url]
      logger.log("[updateArticulo] Convirtiendo imagen_url a array:", [formData.imagen_url])
    }
    // Si no se proporciona ninguna, NO incluir imagenes en updateData (se preservan las existentes)

    logger.log("[v0] Actualizando artículo con datos:", updateData)
    logger.log("[v0] Artículo actual:", articuloActual)

    const { data, error } = await adminClient
      .from("articulos")
      .update(updateData)
      .eq("id", id)
      .select()
      .single()

    if (error) {
      registrarErrorServidor("[v0] Error en update:", error)
      throw error
    }

    revalidatePath("/articulos")
    revalidatePath(`/articulos/${id}`)
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error actualizando artículo:", error)
    return { success: false, error: error.message || "Error al actualizar artículo" }
  }
}

export async function deleteArticulo(id: string) {
  const __auth = await exigirModulo("articulos", "eliminar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    mockStore.deleteArticulo(id)
    revalidatePath("/articulos")
    return { success: true }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[deleteArticulo] Intentando eliminar artículo:", id)
    
    const { error } = await adminClient.from("articulos").delete().eq("id", id)

    if (error) {
      registrarErrorServidor("[deleteArticulo] Error de Supabase:", error)
      throw error
    }

    logger.log("[deleteArticulo] Artículo eliminado exitosamente:", id)
    revalidatePath("/articulos")
    revalidatePath(`/articulos/${id}`)
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[deleteArticulo] Error eliminando artículo:", error)
    return { success: false, error: error.message || "Error al eliminar artículo" }
  }
}

export async function getArticuloById(id: string) {
  const __auth = await exigirModulo(["articulos", "reservas", "pedidos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
    registrarErrorServidor("[v0] Error obteniendo artículo:", error)
    return { success: false, error: "Error al obtener artículo" }
  }
}

export async function getHistorialArticulo(articuloId: string) {
  const __auth = await exigirModulo("articulos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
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
    registrarErrorServidor("[v0] Error obteniendo historial:", error)
    return { success: false, data: [], error: "Error al obtener historial" }
  }
}

"use server"

import { createServerClient, createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { mockStore } from "@/lib/mock-data-store"
import { revalidatePath } from "next/cache"
import { crearAlbaranesPedido } from "./albaranes-actions"

export async function getPedidos(filters?: {
  estado?: string
  search?: string
  fechaDesde?: string
  fechaHasta?: string
}) {
  console.log("[Pedidos] ===== getPedidos() LLAMADO =====", { filters })
  
  if (!shouldUseSupabase()) {
    console.log("[v0] Usando datos mock para pedidos")
    let pedidos = mockStore.getReservas()

    if (filters?.estado && filters.estado !== "todos") {
      pedidos = pedidos.filter((p) => p.estado === filters.estado)
    }

    if (filters?.search) {
      const searchLower = filters.search.toLowerCase()
      pedidos = pedidos.filter(
        (p) =>
          p.numeroPedido.toLowerCase().includes(searchLower) ||
          p.cliente.toLowerCase().includes(searchLower) ||
          p.empresa?.toLowerCase().includes(searchLower) ||
          p.telefono.includes(searchLower) ||
          p.email.toLowerCase().includes(searchLower),
      )
    }

    if (filters?.fechaDesde) {
      pedidos = pedidos.filter((p) => p.fecha_desde >= filters.fechaDesde!)
    }

    if (filters?.fechaHasta) {
      pedidos = pedidos.filter((p) => p.fecha_desde <= filters.fechaHasta!)
    }

    return { success: true, data: pedidos }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    console.log("[v0] Supabase no disponible, usando mock")
    return { success: true, data: mockStore.getReservas() }
  }

  try {
    console.log("[Pedidos] Obteniendo pedidos con filtros:", filters)
    
    let query = supabase
      .from("pedidos")
      .select(`
        *,
        items_pedido(*),
        usuarios:cliente_id (
          nombre,
          email,
          telefono
        )
      `)
      .order("created_at", { ascending: false })

    if (filters?.estado && filters.estado !== "todos") {
      query = query.eq("estado", filters.estado)
    }

    if (filters?.search) {
      query = query.or(`numero_pedido.ilike.%${filters.search}%,cliente_nombre.ilike.%${filters.search}%`)
    }

    if (filters?.fechaDesde) {
      query = query.gte("fecha_inicio", filters.fechaDesde)
    }

    if (filters?.fechaHasta) {
      query = query.lte("fecha_inicio", filters.fechaHasta)
    }

    const { data: pedidos, error } = await query

    if (error) {
      console.error("[Pedidos] Error obteniendo pedidos de Supabase:", error)
      return { success: false, error: error.message, data: [] }
    }

    if (!pedidos || pedidos.length === 0) {
      console.log("[Pedidos] No se encontraron pedidos")
      return { success: true, data: [] }
    }

    console.log("[Pedidos] Pedidos obtenidos:", pedidos.length)

    console.log("[Pedidos] Pedidos obtenidos:", pedidos.length)

    // Obtener los items de todos los pedidos
    const pedidoIds = pedidos.map((p: any) => p.id)
    console.log("[Pedidos] Obteniendo items para", pedidoIds.length, "pedidos...")
    
    const { data: items, error: itemsError } = await supabase
      .from("items_pedido")
      .select("pedido_id, articulo_id, articulo_codigo, articulo_nombre, cantidad, precio_unitario, subtotal")
      .in("pedido_id", pedidoIds)

    if (itemsError) {
      console.error("[Pedidos] Error obteniendo items de pedidos:", itemsError)
    } else {
      console.log("[Pedidos] Items obtenidos:", items?.length || 0)
    }

    // Agrupar items por pedido_id
    const itemsByPedido: Record<string, any[]> = {}
    if (items) {
      items.forEach((item: any) => {
        if (!itemsByPedido[item.pedido_id]) {
          itemsByPedido[item.pedido_id] = []
        }
        itemsByPedido[item.pedido_id].push(item)
      })
    }

    // Añadir los items a cada pedido
    const pedidosConArticulos = pedidos.map((pedido: any) => ({
      ...pedido,
      articulos: itemsByPedido[pedido.id] || [],
    }))

    console.log("[Pedidos] Devolviendo", pedidosConArticulos.length, "pedidos con artículos")
    return { success: true, data: pedidosConArticulos }
  } catch (error) {
    console.error("[v0] Error obteniendo pedidos, usando mock:", error)
    return { success: true, data: mockStore.getReservas() }
  }
}

export async function createPedido(formData: {
  cliente_id?: string
  cliente_nombre?: string
  cliente_email?: string
  cliente_telefono?: string
  cliente_empresa?: string
  cliente_nif?: string
  fecha_inicio?: string
  fecha_fin?: string
  fecha_pedido?: string
  fecha_entrega?: string
  fecha_devolucion?: string
  calle?: string
  codigo_postal?: string
  ciudad?: string
  estado?: string
  notas?: string
  idFiscal?: string
  empresa?: string
  telefono?: string
  email?: string
  articulos?: Array<{ articulo_id: string; cantidad: number; precio_unitario: number; nombre?: string; articulo_codigo?: string; articulo_nombre?: string }>
  items?: Array<{ articulo_id: string; cantidad: number; precio_unitario: number; nombre?: string; articulo_codigo?: string; articulo_nombre?: string }>
  total?: number
}) {
  if (!shouldUseSupabase()) {
    console.log("[v0] Usando datos mock para crear pedido")
    const cliente = mockStore.getClientes().find((c) => c.id === formData.cliente_id)

    const newReserva = mockStore.addReserva({
      numeroPedido: `RES-${new Date().getFullYear()}-${String(mockStore.getReservas().length + 1).padStart(3, "0")}`,
      cliente_id: formData.cliente_id,
      cliente: formData.cliente_nombre || cliente?.nombre || "Cliente",
      empresa: formData.empresa || cliente?.empresa,
      telefono: formData.telefono || cliente?.telefono || "",
      email: formData.email || cliente?.email || "",
      fecha_desde: formData.fecha_entrega,
      fecha_hasta: formData.fecha_devolucion,
      fechaInicio: formData.fecha_entrega,
      fechaFin: formData.fecha_devolucion,
      ubicacion: `${formData.calle || ""}, ${formData.codigo_postal || ""} ${formData.ciudad || ""}`.trim(),
      calle: formData.calle,
      codigo_postal: formData.codigo_postal,
      ciudad: formData.ciudad,
      estado: formData.estado as any,
      articulos:
        formData.articulos?.map((a) => {
          const articulo = mockStore.getArticulo(a.articulo_id)
          return {
            articulo_id: a.articulo_id,
            nombre: a.nombre || articulo?.nombre || "Artículo",
            cantidad: a.cantidad,
            precio_unitario: a.precio_unitario,
          }
        }) || [],
      total: formData.total || 0,
      notas: formData.notas,
    })

    revalidatePath("/pedidos")
    revalidatePath("/reservas")
    return { success: true, data: newReserva }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    console.log("[Pedidos] Iniciando creación de pedido...")
    console.log("[Pedidos] FormData recibido:", JSON.stringify(formData, null, 2))
    
    const { count } = await supabase.from("pedidos").select("*", { count: "exact", head: true })

    const numeroPedido = `PED-${new Date().getFullYear()}-${String((count || 0) + 1).padStart(4, "0")}`

    // Excluir campos que no van en la tabla pedidos
    const { articulos, items, total, email, telefono, empresa, idFiscal, fecha_devolucion, direccion_entrega, ...pedidoData } =
      formData

    // Usar items si articulos no está presente (compatibilidad con nuevo formato)
    const articulosData = items || articulos || []
    console.log("[Pedidos] Artículos a procesar:", articulosData.length)

    // Manejar fechas flexiblemente
    const fechaInicio = formData.fecha_inicio || formData.fecha_entrega || formData.fecha_pedido
    const fechaFin = formData.fecha_fin || formData.fecha_devolucion
    
    if (!fechaInicio || !fechaFin) {
      console.error("[Pedidos] Faltan fechas:", { fechaInicio, fechaFin })
      return { success: false, error: "Fechas de inicio y fin son requeridas" }
    }

    const dias = Math.ceil(
      (new Date(fechaFin).getTime() - new Date(fechaInicio).getTime()) /
        (1000 * 60 * 60 * 24),
    )
    console.log("[Pedidos] Días calculados:", dias)
    
    const subtotal = articulosData.reduce((sum, art) => sum + art.cantidad * art.precio_unitario * dias, 0)
    const iva = subtotal * 0.21
    const totalCalculado = subtotal + iva
    
    console.log("[Pedidos] Totales:", { subtotal, iva, total: totalCalculado })

    // Convertir cliente_id vacío a null para evitar error de UUID
    const clienteId = formData.cliente_id && formData.cliente_id.trim() !== "" ? formData.cliente_id : null

    console.log("[Pedidos] Insertando pedido en BD...")
    const { data: pedido, error: pedidoError } = await supabase
      .from("pedidos")
      .insert([
        {
          cliente_id: clienteId,
          numero_pedido: numeroPedido,
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
          fecha_entrega: new Date().toISOString(),
          cliente_nombre: formData.cliente_nombre,
          cliente_email: formData.cliente_email || email,
          cliente_telefono: formData.cliente_telefono || telefono,
          cliente_empresa: formData.cliente_empresa || empresa,
          cliente_nif: formData.cliente_nif || idFiscal,
          calle: formData.calle,
          codigo_postal: formData.codigo_postal,
          ciudad: formData.ciudad,
          estado: formData.estado || 'confirmado',
          notas: formData.notas,
          subtotal,
          iva,
          total: totalCalculado,
        },
      ])
      .select(`
        id,
        numero_pedido,
        cliente_id,
        cliente_nombre,
        cliente_email,
        cliente_telefono,
        cliente_empresa,
        cliente_nif,
        fecha_inicio,
        fecha_fin,
        fecha_entrega,
        calle,
        codigo_postal,
        ciudad,
        estado,
        notas,
        subtotal,
        iva,
        total,
        created_at
      `)
      .single()

    if (pedidoError) {
      console.error("[Pedidos] Error insertando pedido:", pedidoError)
      throw pedidoError
    }

    console.log("[Pedidos] Pedido insertado con ID:", pedido.id)

    if (articulosData && articulosData.length > 0) {
      console.log("[Pedidos] Insertando", articulosData.length, "artículos en items_pedido...")
      
      const itemsPedido = articulosData.map((art) => ({
        pedido_id: pedido.id,
        articulo_id: art.articulo_id,
        cantidad: art.cantidad,
        precio_unitario: art.precio_unitario,
        subtotal: art.cantidad * art.precio_unitario * dias,
      }))

      console.log("[Pedidos] Items a insertar:", JSON.stringify(itemsPedido, null, 2))

      const { data: insertedItems, error: itemsError } = await supabase.from("items_pedido").insert(itemsPedido).select()

      if (itemsError) {
        console.error("[Pedidos] Error insertando items:", itemsError)
        await supabase.from("pedidos").delete().eq("id", pedido.id)
        throw itemsError
      }

      console.log("[Pedidos] Items insertados exitosamente:", insertedItems?.length || 0)
    } else {
      console.warn("[Pedidos] NO HAY ARTÍCULOS PARA INSERTAR!")
    }

    console.log("[Pedidos] Pedido creado exitosamente:", numeroPedido)
    
    // Crear automáticamente los albaranes de entrega y recogida
    if (shouldUseSupabase()) {
      await crearAlbaranesPedido(pedido.id, pedido)
    }
    
    revalidatePath("/pedidos")
    revalidatePath("/reservas")
    revalidatePath("/facturacion")
    return { success: true, data: pedido }
  } catch (error) {
    console.error("[v0] Error creando pedido:", error)
    return { success: false, error: "Error al crear pedido" }
  }
}

export async function updatePedido(id: string, formData: any) {
  if (!shouldUseSupabase()) {
    const updated = mockStore.updateReserva(id, formData)
    revalidatePath("/pedidos")
    return { success: true, data: updated }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase.from("pedidos").update(formData).eq("id", id).select().single()

    if (error) throw error

    revalidatePath("/pedidos")
    return { success: true, data }
  } catch (error) {
    console.error("[v0] Error actualizando pedido:", error)
    return { success: false, error: "Error al actualizar pedido" }
  }
}

export async function deletePedido(id: string) {
  if (!shouldUseSupabase()) {
    revalidatePath("/pedidos")
    return { success: true }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { error } = await supabase.from("pedidos").delete().eq("id", id)

    if (error) throw error

    revalidatePath("/pedidos")
    return { success: true }
  } catch (error) {
    console.error("[v0] Error eliminando pedido:", error)
    return { success: false, error: "Error al eliminar pedido" }
  }
}

export async function getPedidoById(id: string) {
  if (!shouldUseSupabase()) {
    const reserva = mockStore.getReservas().find((r) => r.id === id)
    return { success: true, data: reserva || null }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    const reserva = mockStore.getReservas().find((r) => r.id === id)
    return { success: true, data: reserva || null }
  }

  try {
    const { data: pedido, error } = await supabase
      .from("pedidos")
      .select(`
        *,
        usuarios:cliente_id (
          nombre,
          email,
          telefono,
          calle,
          ciudad,
          codigo_postal
        )
      `)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      console.error("[v0] Error obteniendo pedido de Supabase, buscando en mock:", error)
      const reserva = mockStore.getReservas().find((r) => r.id === id)
      return { success: true, data: reserva || null }
    }

    if (!pedido) {
      console.log("[v0] No se encontró el pedido con id:", id)
      return { success: true, data: null }
    }

    console.log("[v0] Pedido encontrado, obteniendo items...")

    // Obtener los artículos del pedido desde items_pedido
    const { data: items, error: itemsError } = await supabase
      .from("items_pedido")
      .select(`
        *,
        articulos:articulo_id (
          nombre
        )
      `)
      .eq("pedido_id", id)

    console.log("[v0] Items obtenidos:", { count: items?.length || 0, error: itemsError })

    if (itemsError) {
      console.error("[v0] Error obteniendo items del pedido:", itemsError)
    }

    // Mapear los items para que coincidan con el formato esperado
    const articulos = (items || []).map((item: any) => ({
      id: item.id,
      articulo_id: item.articulo_id,
      nombre: item.articulos?.nombre || "Artículo",
      cantidad: item.cantidad,
      precio_unitario: item.precio_unitario,
      subtotal: item.subtotal,
    }))

    console.log("[v0] Pedido con artículos:", { pedidoId: id, articulosCount: articulos.length })

    return { success: true, data: { ...pedido, articulos } }
  } catch (error) {
    console.error("[v0] Error obteniendo pedido, buscando en mock:", error)
    const reserva = mockStore.getReservas().find((r) => r.id === id)
    return { success: true, data: reserva || null }
  }
}

export async function convertirReservaAPedido(reservaId: string) {
  if (!shouldUseSupabase()) {
    console.log("[v0] Usando datos mock para convertir reserva")
    const reserva = mockStore.getReservas().find((r) => r.id === reservaId)
    if (reserva) {
      mockStore.updateReserva(reservaId, { estado: "confirmado" })
      revalidatePath("/reservas")
      revalidatePath("/pedidos")
      return { success: true, data: reserva }
    }
    return { success: false, error: "Reserva no encontrada" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("pedidos")
      .update({ estado: "confirmado" })
      .eq("id", reservaId)
      .select()
      .single()

    if (error) throw error

    revalidatePath("/reservas")
    revalidatePath("/pedidos")
    return { success: true, data }
  } catch (error) {
    console.error("[v0] Error convirtiendo reserva a pedido:", error)
    return { success: false, error: "Error al convertir reserva a pedido" }
  }
}

export async function getItemsPedido(pedidoId: string) {
  if (!shouldUseSupabase()) {
    return { success: true, data: [] }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    const { data, error } = await supabase
      .from('items_pedido')
      .select(`
        articulo_codigo, 
        articulo_nombre, 
        cantidad, 
        precio_unitario, 
        subtotal,
        articulo_id,
        articulos (
          codigo,
          nombre,
          descripcion
        )
      `)
      .eq('pedido_id', pedidoId)

    if (error) throw error

    // Asegurar que cada item tenga nombre (de items_pedido o de artículos)
    const itemsConNombre = (data || []).map((item: any) => ({
      articulo_codigo: item.articulo_codigo || item.articulos?.codigo || '',
      articulo_nombre: item.articulo_nombre || item.articulos?.nombre || item.articulos?.descripcion || 'Sin descripción',
      cantidad: item.cantidad || 0,
      precio_unitario: item.precio_unitario || 0,
      subtotal: item.subtotal || 0,
    }))

    console.log('[getItemsPedido] Items procesados:', itemsConNombre)

    return { success: true, data: itemsConNombre }
  } catch (error) {
    console.error("[Pedidos] Error obteniendo items:", error)
    return { success: false, error: "Error al obtener items del pedido", data: [] }
  }
}

"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

// ============================================
// UTILIDADES
// ============================================

/**
 * Recalcular totales de una reserva (items + extras + IVA)
 */
async function recalcularTotalesReserva(supabase: any, reservaId: string) {
  try {
    // Obtener total de items
    const { data: items } = await supabase
      .from("items_reserva")
      .select("subtotal")
      .eq("reserva_id", reservaId)
    
    const totalItems = items?.reduce((sum: number, item: any) => sum + (item.subtotal || 0), 0) || 0

    // Obtener total de extras
    const { data: extras } = await supabase
      .from("extras_reserva")
      .select("subtotal")
      .eq("reserva_id", reservaId)
    
    const totalExtras = extras?.reduce((sum: number, extra: any) => sum + (extra.subtotal || 0), 0) || 0

    // Calcular totales
    const subtotal = totalItems + totalExtras
    const iva = subtotal * 0.21
    const total = subtotal + iva

    // Actualizar reserva
    await supabase
      .from("reservas")
      .update({
        subtotal,
        iva,
        total,
        updated_at: new Date().toISOString(),
      })
      .eq("id", reservaId)

    console.log(`[Extras] Totales recalculados para reserva ${reservaId}:`, { subtotal, iva, total })
  } catch (error) {
    console.error("[Extras] Error recalculando totales de reserva:", error)
  }
}

/**
 * Recalcular totales de un pedido (items + extras + IVA)
 */
async function recalcularTotalesPedido(supabase: any, pedidoId: string) {
  try {
    console.log(`[Extras] Iniciando recálculo de totales para pedido ${pedidoId}`)

    // Obtener fechas del pedido para calcular días
    const { data: pedidoData, error: pedidoError } = await supabase
      .from("pedidos")
      .select("fecha_inicio, fecha_fin")
      .eq("id", pedidoId)
      .single()

    if (pedidoError) {
      console.error("[Extras] Error obteniendo fechas del pedido:", pedidoError)
      return
    }

    // Calcular días del alquiler
    let dias = 0
    if (pedidoData.fecha_inicio && pedidoData.fecha_fin) {
      const start = new Date(pedidoData.fecha_inicio)
      const end = new Date(pedidoData.fecha_fin)
      dias = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
      if (dias < 1) dias = 1 // Mínimo 1 día
    }

    console.log(`[Extras] Días del alquiler: ${dias}`)

    // Obtener total de items (subtotal diario * días)
    const { data: items, error: itemsError } = await supabase
      .from("items_pedido")
      .select("subtotal")
      .eq("pedido_id", pedidoId)

    if (itemsError) {
      console.error("[Extras] Error obteniendo items:", itemsError)
      return
    }

    const totalItemsDiario = items?.reduce((sum: number, item: any) => sum + (item.subtotal || 0), 0) || 0
    const totalItems = totalItemsDiario * dias
    console.log(`[Extras] Total items diario: ${totalItemsDiario}, total para período: ${totalItems}, num items: ${items?.length || 0}`)

    // Obtener total de extras
    const { data: extras, error: extrasError } = await supabase
      .from("extras_pedido")
      .select("subtotal")
      .eq("pedido_id", pedidoId)

    if (extrasError) {
      console.error("[Extras] Error obteniendo extras:", extrasError)
      return
    }

    const totalExtras = extras?.reduce((sum: number, extra: any) => sum + (extra.subtotal || 0), 0) || 0
    console.log(`[Extras] Total extras: ${totalExtras}, num extras: ${extras?.length || 0}`)

    // Calcular totales
    const subtotal = totalItems + totalExtras
    const iva = subtotal * 0.21
    const total = subtotal + iva

    console.log(`[Extras] Nuevos totales - subtotal: ${subtotal}, iva: ${iva}, total: ${total}`)

    // Actualizar pedido
    const { error: updateError } = await supabase
      .from("pedidos")
      .update({
        subtotal,
        iva,
        total,
        updated_at: new Date().toISOString(),
      })
      .eq("id", pedidoId)

    if (updateError) {
      console.error("[Extras] Error actualizando pedido:", updateError)
      return
    }

    console.log(`[Extras] Totales recalculados exitosamente para pedido ${pedidoId}`)
  } catch (error) {
    console.error("[Extras] Error general recalculando totales:", error)
  }
}

/**
 * Recalcular totales de una reserva - Versión pública
 */
export async function recalcularTotalesReservaPublic(reservaId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    await recalcularTotalesReserva(supabase, reservaId)
    revalidatePath("/reservas")
    revalidatePath(`/reservas/${reservaId}`)
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

/**
 * Recalcular totales de un pedido - Versión pública
 */
export async function recalcularTotalesPedidoPublic(pedidoId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    await recalcularTotalesPedido(supabase, pedidoId)
    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${pedidoId}`)
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

// ============================================
// TIPOS DE EXTRAS (Catálogo)
// ============================================

export interface TipoExtra {
  id: string
  nombre: string
  descripcion?: string
  tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
  precio_base: number
  activo: boolean
}

/**
 * Obtener todos los tipos de extras activos
 */
export async function getTiposExtras() {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("tipos_extras")
      .select("*")
      .eq("activo", true)
      .order("nombre")

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error("[getTiposExtras] Error:", error)
    return { success: false, data: [], error: error.message }
  }
}

/**
 * Crear un nuevo tipo de extra
 */
export async function createTipoExtra(datos: {
  nombre: string
  descripcion?: string
  tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
  precio_base: number
}) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("tipos_extras")
      .insert({
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        tipo_calculo: datos.tipo_calculo,
        precio_base: datos.precio_base,
        activo: true,
      })
      .select()
      .single()

    if (error) throw error

    revalidatePath("/configuracion")
    return { success: true, data }
  } catch (error: any) {
    console.error("[createTipoExtra] Error:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// EXTRAS DE PEDIDOS
// ============================================

export interface ExtraPedido {
  id: string
  pedido_id: string
  tipo_extra_id?: string
  nombre: string
  descripcion?: string
  tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
  precio_unitario: number
  cantidad: number
  subtotal: number
}

/**
 * Obtener extras de un pedido
 */
export async function getExtrasPedido(pedidoId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("extras_pedido")
      .select("*")
      .eq("pedido_id", pedidoId)
      .order("created_at")

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error("[getExtrasPedido] Error:", error)
    return { success: false, data: [], error: error.message }
  }
}

/**
 * Agregar extra a un pedido
 */
export async function agregarExtraPedido(datos: {
  pedido_id: string
  tipo_extra_id?: string
  nombre: string
  descripcion?: string
  tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
  precio_unitario: number
  cantidad: number
}) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const subtotal = datos.precio_unitario * datos.cantidad

    const { data, error } = await supabase
      .from("extras_pedido")
      .insert({
        pedido_id: datos.pedido_id,
        tipo_extra_id: datos.tipo_extra_id,
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        tipo_calculo: datos.tipo_calculo,
        precio_unitario: datos.precio_unitario,
        cantidad: datos.cantidad,
        subtotal,
      })
      .select()
      .single()

    if (error) throw error

    // Recalcular totales del pedido
    await recalcularTotalesPedido(supabase, datos.pedido_id)

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${datos.pedido_id}`)
    return { success: true, data }
  } catch (error: any) {
    console.error("[agregarExtraPedido] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Actualizar extra de pedido
 */
export async function updateExtraPedido(
  id: string,
  datos: {
    nombre?: string
    descripcion?: string
    precio_unitario?: number
    cantidad?: number
  }
) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener datos actuales
    const { data: extraActual, error: errorActual } = await supabase
      .from("extras_pedido")
      .select("*")
      .eq("id", id)
      .single()

    if (errorActual) throw errorActual

    const precioFinal = datos.precio_unitario ?? extraActual.precio_unitario
    const cantidadFinal = datos.cantidad ?? extraActual.cantidad
    const subtotal = precioFinal * cantidadFinal

    const { data, error } = await supabase
      .from("extras_pedido")
      .update({
        ...datos,
        subtotal,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    // Recalcular totales del pedido
    await recalcularTotalesPedido(supabase, extraActual.pedido_id)

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${extraActual.pedido_id}`)
    return { success: true, data }
  } catch (error: any) {
    console.error("[updateExtraPedido] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Eliminar extra de pedido
 */
export async function eliminarExtraPedido(id: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener pedido_id antes de eliminar
    const { data: extra, error: errorExtra } = await supabase
      .from("extras_pedido")
      .select("pedido_id")
      .eq("id", id)
      .single()

    if (errorExtra) throw errorExtra

    const { error } = await supabase
      .from("extras_pedido")
      .delete()
      .eq("id", id)

    if (error) throw error

    // Recalcular totales del pedido
    await recalcularTotalesPedido(supabase, extra.pedido_id)

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${extra.pedido_id}`)
    return { success: true }
  } catch (error: any) {
    console.error("[eliminarExtraPedido] Error:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// EXTRAS DE RESERVAS
// ============================================

export interface ExtraReserva {
  id: string
  reserva_id: string
  tipo_extra_id?: string
  nombre: string
  descripcion?: string
  tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
  precio_unitario: number
  cantidad: number
  subtotal: number
}

/**
 * Obtener extras de una reserva
 */
export async function getExtrasReserva(reservaId: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("extras_reserva")
      .select("*")
      .eq("reserva_id", reservaId)
      .order("created_at")

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error("[getExtrasReserva] Error:", error)
    return { success: false, data: [], error: error.message }
  }
}

/**
 * Agregar extra a una reserva
 */
export async function agregarExtraReserva(datos: {
  reserva_id: string
  tipo_extra_id?: string
  nombre: string
  descripcion?: string
  tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
  precio_unitario: number
  cantidad: number
}) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const subtotal = datos.precio_unitario * datos.cantidad

    const { data, error } = await supabase
      .from("extras_reserva")
      .insert({
        reserva_id: datos.reserva_id,
        tipo_extra_id: datos.tipo_extra_id,
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        tipo_calculo: datos.tipo_calculo,
        precio_unitario: datos.precio_unitario,
        cantidad: datos.cantidad,
        subtotal,
      })
      .select()
      .single()

    if (error) throw error

    // Recalcular totales de la reserva
    await recalcularTotalesReserva(supabase, datos.reserva_id)

    revalidatePath("/reservas")
    revalidatePath(`/reservas/${datos.reserva_id}`)
    return { success: true, data }
  } catch (error: any) {
    console.error("[agregarExtraReserva] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Actualizar extra de reserva
 */
export async function updateExtraReserva(
  id: string,
  datos: {
    nombre?: string
    descripcion?: string
    precio_unitario?: number
    cantidad?: number
  }
) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener datos actuales
    const { data: extraActual, error: errorActual } = await supabase
      .from("extras_reserva")
      .select("*")
      .eq("id", id)
      .single()

    if (errorActual) throw errorActual

    const precioFinal = datos.precio_unitario ?? extraActual.precio_unitario
    const cantidadFinal = datos.cantidad ?? extraActual.cantidad
    const subtotal = precioFinal * cantidadFinal

    const { data, error } = await supabase
      .from("extras_reserva")
      .update({
        ...datos,
        subtotal,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    // Recalcular totales de la reserva
    await recalcularTotalesReserva(supabase, extraActual.reserva_id)

    revalidatePath("/reservas")
    revalidatePath(`/reservas/${extraActual.reserva_id}`)
    return { success: true, data }
  } catch (error: any) {
    console.error("[updateExtraReserva] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Eliminar extra de reserva
 */
export async function eliminarExtraReserva(id: string) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener reserva_id antes de eliminar
    const { data: extra, error: errorExtra } = await supabase
      .from("extras_reserva")
      .select("reserva_id")
      .eq("id", id)
      .single()

    if (errorExtra) throw errorExtra

    const { error } = await supabase
      .from("extras_reserva")
      .delete()
      .eq("id", id)

    if (error) throw error

    // Recalcular totales de la reserva
    await recalcularTotalesReserva(supabase, extra.reserva_id)

    revalidatePath("/reservas")
    revalidatePath(`/reservas/${extra.reserva_id}`)
    return { success: true }
  } catch (error: any) {
    console.error("[eliminarExtraReserva] Error:", error)
    return { success: false, error: error.message }
  }
}

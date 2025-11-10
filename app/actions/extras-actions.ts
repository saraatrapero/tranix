"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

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

    revalidatePath("/reservas")
    revalidatePath(`/reservas/${extra.reserva_id}`)
    return { success: true }
  } catch (error: any) {
    console.error("[eliminarExtraReserva] Error:", error)
    return { success: false, error: error.message }
  }
}

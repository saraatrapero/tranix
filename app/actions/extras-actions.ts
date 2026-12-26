"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { ivaDeCliente } from "@/lib/iva-server"
import { cuotaIva } from "@/lib/iva"

import { exigirModulo } from "@/lib/auth-helpers"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { diasAlquiler, importeLinea, redondear } from "@/lib/importes"

// ============================================
// UTILIDADES
// ============================================

/**
 * Vuelve a calcular el importe de cada línea con sus fechas y su tipo de facturación, corrige las que
 * no coincidan y devuelve la suma sin IVA.
 */
async function recalcularLineas(supabase: any, tabla: string, columna: string, id: string, fechas: any): Promise<number> {
  const { data, error } = await supabase.from(tabla).select("id, cantidad, precio_unitario, subtotal, tipo_facturacion").eq(columna, id)
  if (error) throw error
  let suma = 0
  for (const l of data || []) {
    const importe = importeLinea(l, fechas.fecha_inicio, fechas.fecha_fin)
    suma += importe
    if (Number(l.subtotal) !== importe) {
      const { error } = await supabase.from(tabla).update({ subtotal: importe }).eq("id", l.id)
      if (error) throw error
    }
  }
  return redondear(suma)
}

/** Igual con los extras: solo cambian con las fechas los que se cobran por día. */
async function recalcularExtras(supabase: any, tabla: string, columna: string, id: string, fechas: any): Promise<number> {
  const { data, error } = await supabase.from(tabla).select("id, cantidad, precio_unitario, subtotal, tipo_calculo").eq(columna, id)
  if (error) throw error
  const dias = diasAlquiler(fechas.fecha_inicio, fechas.fecha_fin)
  let suma = 0
  for (const x of data || []) {
    let importe = Number(x.subtotal) || 0
    if (x.tipo_calculo === "por_dia") {
      importe = redondear((Number(x.cantidad) || 0) * (Number(x.precio_unitario) || 0) * dias)
      if (Number(x.subtotal) !== importe) {
        const { error } = await supabase.from(tabla).update({ subtotal: importe }).eq("id", x.id)
        if (error) throw error
      }
    }
    suma += importe
  }
  return redondear(suma)
}

/**
 * Recalcular totales de una reserva (items + extras + IVA)
 */
async function recalcularTotalesReserva(supabase: any, reservaId: string) {
  try {
    // Obtener reserva para calcular días
    const { data: reserva } = await supabase
      .from("reservas")
      .select("fecha_inicio, fecha_fin, cliente_id")
      .eq("id", reservaId)
      .single()

    if (!reserva) {
      registrarErrorServidor("[Extras] Reserva no encontrada:", reservaId)
      return
    }

    const totalItems = await recalcularLineas(supabase, "items_reserva", "reserva_id", reservaId, reserva)

    const totalExtras = await recalcularExtras(supabase, "extras_reserva", "reserva_id", reservaId, reserva)
    logger.log(`[Extras] Total extras: ${totalExtras}`)

    // Calcular totales
    const subtotal = totalItems + totalExtras
    const { tipo: tipoIva } = await ivaDeCliente(reserva.cliente_id)
    const iva = cuotaIva(subtotal, tipoIva)
    const total = subtotal + iva

    logger.log(`[Extras] Totales recalculados para reserva ${reservaId}:`, { subtotal, iva, total })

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
  } catch (error) {
    registrarErrorServidor("[Extras] Error recalculando totales de reserva:", error)
  }
}

/**
 * Recalcular totales de un pedido (items + extras + IVA)
 */
async function recalcularTotalesPedido(supabase: any, pedidoId: string) {
  try {
    logger.log(`[Extras] Iniciando recálculo de totales para pedido ${pedidoId}`)

    const { data: fechas, error: fechasError } = await supabase.from("pedidos").select("fecha_inicio, fecha_fin").eq("id", pedidoId).single()
    if (fechasError) {
      registrarErrorServidor("[Extras] Error obteniendo el pedido:", fechasError)
      return
    }
    const totalItems = await recalcularLineas(supabase, "items_pedido", "pedido_id", pedidoId, fechas)

    const totalExtras = await recalcularExtras(supabase, "extras_pedido", "pedido_id", pedidoId, fechas)

    // Calcular totales
    const subtotal = totalItems + totalExtras
    const { data: cabPedido } = await supabase.from("pedidos").select("cliente_id").eq("id", pedidoId).maybeSingle()
    const { tipo: tipoIva } = await ivaDeCliente(cabPedido?.cliente_id)
    const iva = cuotaIva(subtotal, tipoIva)
    const total = subtotal + iva

    logger.log(`[Extras] Nuevos totales - subtotal: ${subtotal}, iva: ${iva}, total: ${total}`)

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
      registrarErrorServidor("[Extras] Error actualizando pedido:", updateError)
      return
    }

    logger.log(`[Extras] Totales recalculados exitosamente para pedido ${pedidoId}`)
  } catch (error) {
    registrarErrorServidor("[Extras] Error general recalculando totales:", error)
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
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "facturacion"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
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
    registrarErrorServidor("[getTiposExtras] Error:", error)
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
  const __auth = await exigirModulo(["reservas", "pedidos"], "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
    registrarErrorServidor("[createTipoExtra] Error:", error)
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
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "facturacion"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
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
    registrarErrorServidor("[getExtrasPedido] Error:", error)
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
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Calcular subtotal según tipo_calculo
    let subtotal = 0

    if (datos.tipo_calculo === 'fijo') {
      subtotal = datos.precio_unitario * datos.cantidad
    } else if (datos.tipo_calculo === 'por_dia') {
      // Obtener días del pedido
      const { data: pedido } = await supabase
        .from("pedidos")
        .select("fecha_inicio, fecha_fin")
        .eq("id", datos.pedido_id)
        .single()

      if (pedido) {
        const dias = diasAlquiler(pedido.fecha_inicio, pedido.fecha_fin)
        subtotal = datos.precio_unitario * datos.cantidad * dias
      } else {
        subtotal = datos.precio_unitario * datos.cantidad
      }
    } else if (datos.tipo_calculo === 'por_articulo') {
      // Obtener número de artículos en el pedido
      const { data: items } = await supabase
        .from("items_pedido")
        .select("cantidad")
        .eq("pedido_id", datos.pedido_id)

      const totalArticulos = items?.reduce((sum: number, item: any) => sum + (item.cantidad || 0), 0) || 0
      subtotal = datos.precio_unitario * datos.cantidad * totalArticulos
    } else {
      // Fallback
      subtotal = datos.precio_unitario * datos.cantidad
    }

    logger.log(`[agregarExtraPedido] Calculando subtotal para ${datos.nombre}: ${subtotal} (${datos.tipo_calculo})`)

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
    registrarErrorServidor("[agregarExtraPedido] Error:", error)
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
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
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

    // Recalcular subtotal según tipo_calculo
    let subtotal = 0

    if (extraActual.tipo_calculo === 'fijo') {
      subtotal = precioFinal * cantidadFinal
    } else if (extraActual.tipo_calculo === 'por_dia') {
      // Obtener días del pedido
      const { data: pedido } = await supabase
        .from("pedidos")
        .select("fecha_inicio, fecha_fin")
        .eq("id", extraActual.pedido_id)
        .single()

      if (pedido) {
        const dias = diasAlquiler(pedido.fecha_inicio, pedido.fecha_fin)
        subtotal = precioFinal * cantidadFinal * dias
      } else {
        subtotal = precioFinal * cantidadFinal
      }
    } else if (extraActual.tipo_calculo === 'por_articulo') {
      // Obtener número de artículos en el pedido
      const { data: items } = await supabase
        .from("items_pedido")
        .select("cantidad")
        .eq("pedido_id", extraActual.pedido_id)

      const totalArticulos = items?.reduce((sum: number, item: any) => sum + (item.cantidad || 0), 0) || 0
      subtotal = precioFinal * cantidadFinal * totalArticulos
    } else {
      // Fallback
      subtotal = precioFinal * cantidadFinal
    }

    logger.log(`[updateExtraPedido] Recalculando subtotal para ${extraActual.nombre}: ${subtotal} (${extraActual.tipo_calculo})`)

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
    registrarErrorServidor("[updateExtraPedido] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Eliminar extra de pedido
 */
export async function eliminarExtraPedido(id: string) {
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
    registrarErrorServidor("[eliminarExtraPedido] Error:", error)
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
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "facturacion"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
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
    registrarErrorServidor("[getExtrasReserva] Error:", error)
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
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Calcular subtotal según tipo_calculo
    let subtotal = 0

    if (datos.tipo_calculo === 'fijo') {
      subtotal = datos.precio_unitario * datos.cantidad
    } else if (datos.tipo_calculo === 'por_dia') {
      // Obtener días de la reserva
      const { data: reserva } = await supabase
        .from("reservas")
        .select("fecha_inicio, fecha_fin")
        .eq("id", datos.reserva_id)
        .single()

      if (reserva) {
        const dias = diasAlquiler(reserva.fecha_inicio, reserva.fecha_fin)
        subtotal = datos.precio_unitario * datos.cantidad * dias
      } else {
        subtotal = datos.precio_unitario * datos.cantidad
      }
    } else if (datos.tipo_calculo === 'por_articulo') {
      // Obtener número de artículos en la reserva
      const { data: items } = await supabase
        .from("items_reserva")
        .select("cantidad")
        .eq("reserva_id", datos.reserva_id)

      const totalArticulos = items?.reduce((sum: number, item: any) => sum + (item.cantidad || 0), 0) || 0
      subtotal = datos.precio_unitario * datos.cantidad * totalArticulos
    } else {
      // Fallback
      subtotal = datos.precio_unitario * datos.cantidad
    }

    logger.log(`[agregarExtraReserva] Calculando subtotal para ${datos.nombre}: ${subtotal} (${datos.tipo_calculo})`)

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
    registrarErrorServidor("[agregarExtraReserva] Error:", error)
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
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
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

    // Recalcular subtotal según tipo_calculo
    let subtotal = 0

    if (extraActual.tipo_calculo === 'fijo') {
      subtotal = precioFinal * cantidadFinal
    } else if (extraActual.tipo_calculo === 'por_dia') {
      // Obtener días de la reserva
      const { data: reserva } = await supabase
        .from("reservas")
        .select("fecha_inicio, fecha_fin")
        .eq("id", extraActual.reserva_id)
        .single()

      if (reserva) {
        const dias = diasAlquiler(reserva.fecha_inicio, reserva.fecha_fin)
        subtotal = precioFinal * cantidadFinal * dias
      } else {
        subtotal = precioFinal * cantidadFinal
      }
    } else if (extraActual.tipo_calculo === 'por_articulo') {
      // Obtener número de artículos en la reserva
      const { data: items } = await supabase
        .from("items_reserva")
        .select("cantidad")
        .eq("reserva_id", extraActual.reserva_id)

      const totalArticulos = items?.reduce((sum: number, item: any) => sum + (item.cantidad || 0), 0) || 0
      subtotal = precioFinal * cantidadFinal * totalArticulos
    } else {
      // Fallback
      subtotal = precioFinal * cantidadFinal
    }

    logger.log(`[updateExtraReserva] Recalculando subtotal para ${extraActual.nombre}: ${subtotal} (${extraActual.tipo_calculo})`)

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
    registrarErrorServidor("[updateExtraReserva] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Eliminar extra de reserva
 */
export async function eliminarExtraReserva(id: string) {
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
    registrarErrorServidor("[eliminarExtraReserva] Error:", error)
    return { success: false, error: error.message }
  }
}

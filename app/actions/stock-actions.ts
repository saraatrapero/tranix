"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo } from "@/lib/auth-helpers"

import { createAdminClient } from "@/lib/supabase/server"
import { PEDIDOS_QUE_NO_OCUPAN, RESERVAS_QUE_NO_OCUPAN, listaFiltro, maximoOcupado, type Ocupacion } from "@/lib/ocupacion"

/** Si no se puede leer la ocupación, no se da por libre: podría alquilarse dos veces. */
const sinComprobar = () => ({
  success: false,
  error: "No se ha podido comprobar el stock",
  mensaje: "No se ha podido comprobar el stock. Vuelve a intentarlo.",
  disponible: 0,
  solicitado: 0,
  hayDisponibilidad: false,
})

/**
 * Verifica la disponibilidad de artículos para un rango de fechas
 * considerando reservas y pedidos existentes
 */
export async function verificarDisponibilidad(params: {
  articulo_id: string
  cantidad_solicitada: number
  fecha_inicio: string
  fecha_fin: string
  excluir_reserva_id?: string // Para excluir una reserva al editar
  excluir_pedido_id?: string
}) {
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")
    const {
      articulo_id,
      cantidad_solicitada,
      fecha_inicio,
      fecha_fin,
      excluir_reserva_id,
      excluir_pedido_id,
    } = params

    // 1. Obtener información del artículo y sus entidades
    const { data: articulo, error: articuloError } = await supabase
      .from("articulos")
      .select(`
        id,
        nombre,
        codigo,
        cantidad_total,
        entidades_articulos (
          id,
          codigo_unico,
          estado
        )
      `)
      .eq("id", articulo_id)
      .single()

    if (articuloError || !articulo) {
      return {
        success: false,
        error: "Artículo no encontrado",
        disponible: 0,
      }
    }

    const totalEntidades = articulo.entidades_articulos?.length || articulo.cantidad_total || 0

    // 2. Buscar reservas que se solapen con el rango de fechas
    // Una reserva se solapa si: fecha_inicio_reserva <= fecha_fin_solicitada Y fecha_fin_reserva >= fecha_inicio_solicitada
    let queryReservas = supabase
      .from("reservas")
      .select(`
        id,
        estado,
        fecha_inicio,
        fecha_fin,
        items_reserva!inner (
          id,
          cantidad,
          articulo_id
        )
      `)
      .eq("items_reserva.articulo_id", articulo_id)
      .lte("fecha_inicio", fecha_fin)
      .gte("fecha_fin", fecha_inicio)
      .not("estado", "in", listaFiltro(RESERVAS_QUE_NO_OCUPAN))

    if (excluir_reserva_id) {
      queryReservas = queryReservas.neq("id", excluir_reserva_id)
    }

    const { data: reservasData, error: reservasError } = await queryReservas

    if (reservasError) {
      registrarErrorServidor("[verificarDisponibilidad] Error obteniendo reservas:", reservasError)
      return sinComprobar()
    }

    // 3. Buscar pedidos que se solapen
    let queryPedidos = supabase
      .from("pedidos")
      .select(`
        id,
        estado,
        fecha_inicio,
        fecha_fin,
        items_pedido!inner (
          id,
          cantidad,
          articulo_id
        )
      `)
      .eq("items_pedido.articulo_id", articulo_id)
      .lte("fecha_inicio", fecha_fin)
      .gte("fecha_fin", fecha_inicio)
      .not("estado", "in", listaFiltro(PEDIDOS_QUE_NO_OCUPAN))

    if (excluir_pedido_id) {
      queryPedidos = queryPedidos.neq("id", excluir_pedido_id)
    }

    const { data: pedidosData, error: pedidosError } = await queryPedidos

    if (pedidosError) {
      registrarErrorServidor("[verificarDisponibilidad] Error obteniendo pedidos:", pedidosError)
      return sinComprobar()
    }

    // 4. Unidades ocupadas a la vez en el peor día del rango
    const ocupaciones: Ocupacion[] = []
    for (const reserva of reservasData || []) {
      for (const item of reserva.items_reserva || []) {
        ocupaciones.push({ fecha_inicio: reserva.fecha_inicio, fecha_fin: reserva.fecha_fin, cantidad: item.cantidad })
      }
    }
    for (const pedido of pedidosData || []) {
      for (const item of pedido.items_pedido || []) {
        ocupaciones.push({ fecha_inicio: pedido.fecha_inicio, fecha_fin: pedido.fecha_fin, cantidad: item.cantidad })
      }
    }
    const cantidadOcupada = maximoOcupado(ocupaciones)

    const disponible = Math.max(0, totalEntidades - cantidadOcupada)
    const hayDisponibilidad = disponible >= cantidad_solicitada

    return {
      success: true,
      disponible,
      total: totalEntidades,
      ocupado: cantidadOcupada,
      solicitado: cantidad_solicitada,
      hayDisponibilidad,
      mensaje: hayDisponibilidad
        ? `Hay ${disponible} unidades disponibles`
        : `Solo hay ${disponible} unidades disponibles, pero se solicitaron ${cantidad_solicitada}`,
    }
  } catch (error) {
    registrarErrorServidor("[verificarDisponibilidad] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
      disponible: 0,
    }
  }
}

/**
 * Verifica disponibilidad para múltiples artículos
 */
export async function verificarDisponibilidadMultiple(params: {
  items: Array<{
    articulo_id: string
    cantidad: number
  }>
  fecha_inicio: string
  fecha_fin: string
  excluir_reserva_id?: string
  excluir_pedido_id?: string
}) {
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const resultados = await Promise.all(
    params.items.map((item) =>
      verificarDisponibilidad({
        articulo_id: item.articulo_id,
        // El mismo artículo puede ir en varias líneas: cuentan todas juntas
        cantidad_solicitada: params.items.reduce((s, x) => (x.articulo_id === item.articulo_id ? s + x.cantidad : s), 0),
        fecha_inicio: params.fecha_inicio,
        fecha_fin: params.fecha_fin,
        excluir_reserva_id: params.excluir_reserva_id,
        excluir_pedido_id: params.excluir_pedido_id,
      })
    )
  )

  const todosDisponibles = resultados.every((r) => r.hayDisponibilidad)
  const itemsNoDisponibles = resultados
    .filter((r) => !r.hayDisponibilidad)
    .map((r, index) => ({
      articulo_id: params.items[index].articulo_id,
      disponible: r.disponible,
      solicitado: r.solicitado,
    }))

  return {
    success: true,
    todosDisponibles,
    resultados,
    itemsNoDisponibles,
  }
}

/**
 * Obtiene el calendario de ocupación de un artículo
 * para un rango de fechas extendido (vista de calendario)
 */
export async function obtenerCalendarioOcupacion(params: {
  articulo_id: string
  fecha_inicio: string
  fecha_fin: string
}) {
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")
    const { articulo_id, fecha_inicio, fecha_fin } = params

    // Obtener todas las reservas y pedidos en el rango
    const { data: reservasItems } = await supabase
      .from("items_reserva")
      .select(`
        cantidad,
        reservas (
          id,
          numero_reserva,
          estado,
          fecha_inicio,
          fecha_fin,
          clientes (
            nombre,
            apellidos
          )
        )
      `)
      .eq("articulo_id", articulo_id)
      .not("reservas.estado", "in", listaFiltro(RESERVAS_QUE_NO_OCUPAN))
      .gte("reservas.fecha_fin", fecha_inicio)
      .lte("reservas.fecha_inicio", fecha_fin)

    const { data: pedidosItems } = await supabase
      .from("items_pedido")
      .select(`
        cantidad,
        pedidos (
          id,
          numero_pedido,
          estado,
          fecha_inicio,
          fecha_fin,
          cliente_nombre
        )
      `)
      .eq("articulo_id", articulo_id)
      .not("pedidos.estado", "in", listaFiltro(PEDIDOS_QUE_NO_OCUPAN))
      .gte("pedidos.fecha_fin", fecha_inicio)
      .lte("pedidos.fecha_inicio", fecha_fin)

    // Crear mapa de ocupación por día
    const ocupacionPorDia: {
      [fecha: string]: {
        cantidad: number
        reservas: any[]
        pedidos: any[]
      }
    } = {}

    // Procesar reservas
    if (reservasItems) {
      for (const item of reservasItems) {
        if (item.reservas) {
          const inicio = new Date((item.reservas as any).fecha_inicio)
          const fin = new Date((item.reservas as any).fecha_fin)

          for (
            let d = new Date(inicio);
            d <= fin;
            d.setDate(d.getDate() + 1)
          ) {
            const fechaKey = d.toISOString().split("T")[0]
            if (!ocupacionPorDia[fechaKey]) {
              ocupacionPorDia[fechaKey] = {
                cantidad: 0,
                reservas: [],
                pedidos: [],
              }
            }
            ocupacionPorDia[fechaKey].cantidad += item.cantidad || 0
            ocupacionPorDia[fechaKey].reservas.push(item.reservas)
          }
        }
      }
    }

    // Procesar pedidos
    if (pedidosItems) {
      for (const item of pedidosItems) {
        if ((item.pedidos as any)?.fecha_inicio && (item.pedidos as any)?.fecha_fin) {
          const inicio = new Date((item.pedidos as any)?.fecha_inicio)
          const fin = new Date((item.pedidos as any)?.fecha_fin)

          for (
            let d = new Date(inicio);
            d <= fin;
            d.setDate(d.getDate() + 1)
          ) {
            const fechaKey = d.toISOString().split("T")[0]
            if (!ocupacionPorDia[fechaKey]) {
              ocupacionPorDia[fechaKey] = {
                cantidad: 0,
                reservas: [],
                pedidos: [],
              }
            }
            ocupacionPorDia[fechaKey].cantidad += item.cantidad || 0
            ocupacionPorDia[fechaKey].pedidos.push(item.pedidos)
          }
        }
      }
    }

    return {
      success: true,
      ocupacionPorDia,
    }
  } catch (error) {
    registrarErrorServidor("[obtenerCalendarioOcupacion] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
    }
  }
}

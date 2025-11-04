"use server"

import { createAdminClient } from "@/lib/supabase/server"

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
  try {
    const supabase = createAdminClient()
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
    let queryReservas = supabase
      .from("items_reserva")
      .select(`
        id,
        cantidad,
        articulo_id,
        reservas (
          id,
          estado,
          fecha_inicio,
          fecha_fin
        )
      `)
      .eq("articulo_id", articulo_id)
      .in("reservas.estado", ["confirmada", "pendiente", "en_proceso"])

    if (excluir_reserva_id) {
      queryReservas = queryReservas.neq("reservas.id", excluir_reserva_id)
    }

    const { data: reservasItems, error: reservasError } = await queryReservas

    if (reservasError) {
      console.error("[verificarDisponibilidad] Error obteniendo reservas:", reservasError)
    }

    // 3. Buscar pedidos que se solapen
    let queryPedidos = supabase
      .from("items_pedido")
      .select(`
        id,
        cantidad,
        articulo_id,
        pedidos (
          id,
          estado,
          fecha_inicio,
          fecha_fin
        )
      `)
      .eq("articulo_id", articulo_id)
      .in("pedidos.estado", ["confirmado", "en_proceso", "preparando"])

    if (excluir_pedido_id) {
      queryPedidos = queryPedidos.neq("pedidos.id", excluir_pedido_id)
    }

    const { data: pedidosItems, error: pedidosError } = await queryPedidos

    if (pedidosError) {
      console.error("[verificarDisponibilidad] Error obteniendo pedidos:", pedidosError)
    }

    // 4. Calcular máximo ocupado en cualquier momento del rango
    const ocupaciones: { [fecha: string]: number } = {}

    // Función para verificar si dos rangos de fechas se solapan
    const haySolapamiento = (
      inicio1: string,
      fin1: string,
      inicio2: string,
      fin2: string
    ): boolean => {
      const i1 = new Date(inicio1).getTime()
      const f1 = new Date(fin1).getTime()
      const i2 = new Date(inicio2).getTime()
      const f2 = new Date(fin2).getTime()

      return i1 <= f2 && i2 <= f1
    }

    let cantidadOcupada = 0

    // Contar reservas que se solapan
    if (reservasItems) {
      for (const item of reservasItems) {
        if (
          item.reservas &&
          haySolapamiento(
            fecha_inicio,
            fecha_fin,
            item.reservas.fecha_inicio,
            item.reservas.fecha_fin
          )
        ) {
          cantidadOcupada += item.cantidad || 0
        }
      }
    }

    // Contar pedidos que se solapan
    if (pedidosItems) {
      for (const item of pedidosItems) {
        if (
          item.pedidos &&
          item.pedidos.fecha_inicio &&
          item.pedidos.fecha_fin &&
          haySolapamiento(
            fecha_inicio,
            fecha_fin,
            item.pedidos.fecha_inicio,
            item.pedidos.fecha_fin
          )
        ) {
          cantidadOcupada += item.cantidad || 0
        }
      }
    }

    const disponible = totalEntidades - cantidadOcupada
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
    console.error("[verificarDisponibilidad] Error:", error)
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
  const resultados = await Promise.all(
    params.items.map((item) =>
      verificarDisponibilidad({
        articulo_id: item.articulo_id,
        cantidad_solicitada: item.cantidad,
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
  try {
    const supabase = createAdminClient()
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
      .in("reservas.estado", ["confirmada", "pendiente", "en_proceso"])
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
      .in("pedidos.estado", ["confirmado", "en_proceso", "preparando"])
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
          const inicio = new Date(item.reservas.fecha_inicio)
          const fin = new Date(item.reservas.fecha_fin)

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
        if (item.pedidos?.fecha_inicio && item.pedidos?.fecha_fin) {
          const inicio = new Date(item.pedidos.fecha_inicio)
          const fin = new Date(item.pedidos.fecha_fin)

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
    console.error("[obtenerCalendarioOcupacion] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
    }
  }
}

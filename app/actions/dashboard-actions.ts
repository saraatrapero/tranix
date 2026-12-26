"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import {
  createServerClient,
  shouldUseSupabase,
  isTableNotFoundError,
  markTablesAsNonExistent,
} from "@/lib/supabase/server"
import { mockStore } from "@/lib/mock-data-store"
import { exigirModulo } from "@/lib/auth-helpers"

export async function getDashboardStats() {
  const __auth = await exigirModulo("dashboard", "ver")
  if (!__auth.ok) return { ingresosMes: 0, ingresosMesAnterior: null as number | null, pedidosActivos: 0, articulosDisponibles: 0, totalClientes: 0 }
  if (!shouldUseSupabase()) {
    const reservas = mockStore.getReservas()
    const articulos = mockStore.getArticulos()
    const clientes = mockStore.getClientes()

    return {
      ingresosMes: reservas.reduce((sum, r) => sum + r.total, 0),
      pedidosActivos: reservas.filter((r) => r.estado === "confirmado" || r.estado === "pendiente").length,
      articulosDisponibles: articulos.filter((a) => a.stock_disponible > 0).length,
      totalClientes: clientes.length,
      ingresosMesAnterior: null as number | null,
    }
  }

  const supabase = createServerClient()
  if (!supabase) {
    const reservas = mockStore.getReservas()
    const articulos = mockStore.getArticulos()
    const clientes = mockStore.getClientes()

    return {
      ingresosMes: reservas.reduce((sum, r) => sum + r.total, 0),
      pedidosActivos: reservas.filter((r) => r.estado === "confirmado" || r.estado === "pendiente").length,
      articulosDisponibles: articulos.filter((a) => a.stock_disponible > 0).length,
      totalClientes: clientes.length,
      ingresosMesAnterior: null as number | null,
    }
  }

  try {
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)

    const { data: pedidos, error: pedidosError } = await supabase
      .from("pedidos")
      .select("total")
      .gte("fecha_pedido", startOfMonth.toISOString())

    if (pedidosError) {
      if (isTableNotFoundError(pedidosError)) {
        markTablesAsNonExistent()
        const reservas = mockStore.getReservas()
        const articulos = mockStore.getArticulos()
        const clientes = mockStore.getClientes()

        return {
          ingresosMes: reservas.reduce((sum, r) => sum + r.total, 0),
          pedidosActivos: reservas.filter((r) => r.estado === "confirmado" || r.estado === "pendiente").length,
          articulosDisponibles: articulos.filter((a) => a.stock_disponible > 0).length,
          totalClientes: clientes.length,
      ingresosMesAnterior: null as number | null,
        }
      }
      throw pedidosError
    }

    const ingresosMes = pedidos?.reduce((sum, p) => sum + (p.total || 0), 0) || 0

    const startOfPrevMonth = new Date(startOfMonth)
    startOfPrevMonth.setMonth(startOfPrevMonth.getMonth() - 1)
    const { data: pedidosPrev } = await supabase
      .from("pedidos")
      .select("total")
      .gte("fecha_pedido", startOfPrevMonth.toISOString())
      .lt("fecha_pedido", startOfMonth.toISOString())
    const ingresosMesAnterior = pedidosPrev ? pedidosPrev.reduce((sum, p) => sum + (p.total || 0), 0) : null

    const { count: pedidosActivos, error: activosError } = await supabase
      .from("pedidos")
      .select("*", { count: "exact", head: true })
      .in("estado", ["pendiente", "confirmado", "en_preparacion"])

    if (activosError) throw activosError

    const { count: articulosDisponibles, error: articulosError } = await supabase
      .from("articulos")
      .select("*", { count: "exact", head: true })
      .eq("activo", true)
      .gt("stock_disponible", 0)

    if (articulosError) throw articulosError

    const { count: totalClientes, error: clientesError } = await supabase
      .from("clientes")
      .select("*", { count: "exact", head: true })

    if (clientesError) throw clientesError

    return {
      ingresosMes: ingresosMes,
      ingresosMesAnterior,
      pedidosActivos: pedidosActivos || 0,
      articulosDisponibles: articulosDisponibles || 0,
      totalClientes: totalClientes || 0,
    }
  } catch (error) {
    registrarErrorServidor("[dashboard] error", error)
    return { ingresosMes: 0, ingresosMesAnterior: null as number | null, pedidosActivos: 0, articulosDisponibles: 0, totalClientes: 0 }
  }
}

export async function getRecentOrders() {
  const __auth = await exigirModulo("dashboard", "ver")
  if (!__auth.ok) return []
  if (!shouldUseSupabase()) {
    return mockStore
      .getReservas()
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        numero_pedido: r.numeroPedido,
        fecha_pedido: r.fecha_desde,
        fecha_entrega: r.fecha_hasta,
        estado: r.estado,
        total: r.total,
        usuarios: { nombre: r.cliente, email: r.email },
      }))
  }

  const supabase = createServerClient()
  if (!supabase) {
    return []
  }

  try {
    const { data, error } = await supabase
      .from("pedidos")
      .select(`
        id,
        numero_pedido,
        fecha_pedido,
        fecha_entrega,
        estado,
        total,
        usuarios:cliente_id (
          nombre,
          email
        )
      `)
      .order("fecha_pedido", { ascending: false })
      .limit(5)

    if (error) {
      if (isTableNotFoundError(error)) {
        markTablesAsNonExistent()
        return mockStore
          .getReservas()
          .slice(0, 5)
          .map((r) => ({
            id: r.id,
            numero_pedido: r.numeroPedido,
            fecha_pedido: r.fecha_desde,
            fecha_entrega: r.fecha_hasta,
            estado: r.estado,
            total: r.total,
            usuarios: { nombre: r.cliente, email: r.email },
          }))
      }
      throw error
    }

    return data || []
  } catch (error) {
    registrarErrorServidor("[dashboard] error", error)
    return []
  }
}

export async function getUpcomingDeliveries() {
  const __auth = await exigirModulo("dashboard", "ver")
  if (!__auth.ok) return []
  if (!shouldUseSupabase()) {
    return mockStore
      .getReservasConfirmadas()
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        numero_pedido: r.numeroPedido,
        fecha_entrega: r.fecha_hasta,
        usuarios: { nombre: r.cliente },
      }))
  }

  const supabase = createServerClient()
  if (!supabase) {
    return []
  }

  try {
    const today = new Date()
    const threeDaysFromNow = new Date()
    threeDaysFromNow.setDate(today.getDate() + 3)

    const { data, error } = await supabase
      .from("pedidos")
      .select(`
        id,
        numero_pedido,
        fecha_entrega,
        usuarios:cliente_id (
          nombre
        )
      `)
      .gte("fecha_entrega", today.toISOString())
      .lte("fecha_entrega", threeDaysFromNow.toISOString())
      .in("estado", ["confirmado", "en_preparacion"])
      .order("fecha_entrega", { ascending: true })
      .limit(5)

    if (error) {
      if (isTableNotFoundError(error)) {
        markTablesAsNonExistent()
        return mockStore
          .getReservasConfirmadas()
          .slice(0, 5)
          .map((r) => ({
            id: r.id,
            numero_pedido: r.numeroPedido,
            fecha_entrega: r.fecha_hasta,
            usuarios: { nombre: r.cliente },
          }))
      }
      throw error
    }

    return data || []
  } catch (error) {
    registrarErrorServidor("[dashboard] error", error)
    return []
  }
}

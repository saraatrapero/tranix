"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { createAdminClient } from "@/lib/supabase/server"
import { shouldUseSupabase } from "@/lib/supabase/server"
import { mockDataStore } from "@/lib/mock-data-store"
import { exigirModulo } from "@/lib/auth-helpers"

// ============================================
// TIPOS
// ============================================

export interface EstadisticasGenerales {
  totalFacturado: number
  totalPedidos: number
  pedidosCompletados: number
  pedidosEnCurso: number
  totalClientes: number
  clientesNuevosMes: number
  totalArticulos: number
  articulosDisponibles: number
  tasaOcupacion: number
  ticketMedio: number
}

export interface IngresosPorMes {
  mes: string
  mesNombre: string
  total: number
  cantidad: number
}

export interface ArticuloMasAlquilado {
  id: string
  nombre: string
  codigo: string
  cantidad_total: number
  ingresos_total: number
  categoria: string
}

export interface ClienteTop {
  id: string
  nombre: string
  tipo: string
  total_pedidos: number
  total_facturado: number
  ultimo_pedido: string
}

export interface ResumenPeriodo {
  periodo: string
  fechaInicio: string
  fechaFin: string
  totalFacturado: number
  totalPedidos: number
  ticketMedio: number
  comparativaAnterior: {
    facturado: number
    pedidos: number
  }
}

export interface InformeInventario {
  totalArticulos: number
  articulosDisponibles: number
  articulosAlquilados: number
  articulosMantenimiento: number
  valorInventario: number
  categorias: {
    nombre: string
    cantidad: number
    disponibles: number
  }[]
}

// ============================================
// ESTADÍSTICAS GENERALES
// ============================================

export async function getEstadisticasGenerales(): Promise<{ success: boolean; data?: EstadisticasGenerales; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    // Mock data
    return {
      success: true,
      data: {
        totalFacturado: 45680,
        totalPedidos: 156,
        pedidosCompletados: 142,
        pedidosEnCurso: 14,
        totalClientes: 89,
        clientesNuevosMes: 8,
        totalArticulos: 234,
        articulosDisponibles: 189,
        tasaOcupacion: 72,
        ticketMedio: 292.82
      }
    }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const now = new Date()
    const primerDiaMes = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    
    // Obtener facturas del año actual
    const { data: facturas, error: errorFacturas } = await supabase
      .from("facturas")
      .select("total, estado, created_at")
      .gte("created_at", new Date(now.getFullYear(), 0, 1).toISOString())

    // Obtener pedidos
    const { data: pedidos, error: errorPedidos } = await supabase
      .from("pedidos")
      .select("id, estado, created_at")

    // Obtener clientes
    const { data: clientes, error: errorClientes } = await supabase
      .from("clientes")
      .select("id, created_at")

    // Clientes nuevos este mes
    const { data: clientesNuevos } = await supabase
      .from("clientes")
      .select("id")
      .gte("created_at", primerDiaMes)

    // Obtener artículos
    const { data: articulos, error: errorArticulos } = await supabase
      .from("articulos")
      .select("id, stock_total, stock_disponible")

    const totalFacturado = facturas?.reduce((sum, f) => sum + (f.total || 0), 0) || 0
    const totalPedidos = pedidos?.length || 0
    const pedidosCompletados = pedidos?.filter(p => p.estado === 'completado' || p.estado === 'entregado').length || 0
    const pedidosEnCurso = pedidos?.filter(p => p.estado === 'en_curso' || p.estado === 'pendiente').length || 0
    const totalClientes = clientes?.length || 0
    const clientesNuevosMes = clientesNuevos?.length || 0
    const totalArticulos = articulos?.reduce((sum, a) => sum + (a.stock_total || 1), 0) || 0
    const articulosDisponibles = articulos?.reduce((sum, a) => sum + (a.stock_disponible || 0), 0) || 0
    
    const tasaOcupacion = totalArticulos > 0 
      ? Math.round(((totalArticulos - articulosDisponibles) / totalArticulos) * 100) 
      : 0
    const ticketMedio = totalPedidos > 0 ? totalFacturado / totalPedidos : 0

    return {
      success: true,
      data: {
        totalFacturado,
        totalPedidos,
        pedidosCompletados,
        pedidosEnCurso,
        totalClientes,
        clientesNuevosMes,
        totalArticulos,
        articulosDisponibles,
        tasaOcupacion,
        ticketMedio: Math.round(ticketMedio * 100) / 100
      }
    }
  } catch (error: any) {
    registrarErrorServidor("Error obteniendo estadísticas:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// INGRESOS POR MES
// ============================================

export async function getIngresosPorMes(año?: number): Promise<{ success: boolean; data?: IngresosPorMes[]; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const yearToUse = año || new Date().getFullYear()
  
  if (!shouldUseSupabase()) {
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    const mockData: IngresosPorMes[] = meses.map((mes, i) => ({
      mes: `${yearToUse}-${String(i + 1).padStart(2, '0')}`,
      mesNombre: mes,
      total: Math.round(Math.random() * 10000 + 2000),
      cantidad: Math.round(Math.random() * 20 + 5)
    }))
    return { success: true, data: mockData }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const inicioAño = new Date(yearToUse, 0, 1).toISOString()
    const finAño = new Date(yearToUse, 11, 31, 23, 59, 59).toISOString()

    const { data: facturas, error } = await supabase
      .from("facturas")
      .select("total, fecha_emision, created_at")
      .gte("created_at", inicioAño)
      .lte("created_at", finAño)
      .eq("estado", "emitida")

    if (error) throw error

    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    
    // Agrupar por mes
    const ingresosPorMes: { [key: string]: { total: number; cantidad: number } } = {}
    
    facturas?.forEach(f => {
      const fecha = new Date(f.fecha_emision || f.created_at)
      const mes = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
      if (!ingresosPorMes[mes]) {
        ingresosPorMes[mes] = { total: 0, cantidad: 0 }
      }
      ingresosPorMes[mes].total += f.total || 0
      ingresosPorMes[mes].cantidad += 1
    })

    // Crear array con todos los meses del año
    const resultado: IngresosPorMes[] = []
    for (let i = 0; i < 12; i++) {
      const mes = `${yearToUse}-${String(i + 1).padStart(2, '0')}`
      resultado.push({
        mes,
        mesNombre: mesesNombres[i],
        total: ingresosPorMes[mes]?.total || 0,
        cantidad: ingresosPorMes[mes]?.cantidad || 0
      })
    }

    return { success: true, data: resultado }
  } catch (error: any) {
    registrarErrorServidor("Error obteniendo ingresos por mes:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// ARTÍCULOS MÁS ALQUILADOS
// ============================================

export async function getArticulosMasAlquilados(limite: number = 10): Promise<{ success: boolean; data?: ArticuloMasAlquilado[]; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const mockData: ArticuloMasAlquilado[] = [
      { id: "1", nombre: "Carpa 6x3", codigo: "CAR-001", cantidad_total: 45, ingresos_total: 4500, categoria: "Carpas" },
      { id: "2", nombre: "Mesa rectangular", codigo: "MES-001", cantidad_total: 120, ingresos_total: 2400, categoria: "Mobiliario" },
      { id: "3", nombre: "Silla plegable", codigo: "SIL-001", cantidad_total: 500, ingresos_total: 1500, categoria: "Mobiliario" },
      { id: "4", nombre: "Mantelería blanca", codigo: "MAN-001", cantidad_total: 200, ingresos_total: 1000, categoria: "Textil" },
      { id: "5", nombre: "Generador 5000W", codigo: "GEN-001", cantidad_total: 15, ingresos_total: 3000, categoria: "Equipamiento" },
    ]
    return { success: true, data: mockData }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener items de pedidos con artículos
    const { data: items, error } = await supabase
      .from("items_pedido")
      .select(`
        cantidad,
        precio_unitario,
        articulo_id,
        articulos (
          id,
          nombre,
          codigo,
          categoria
        )
      `)

    if (error) throw error

    // Agrupar por artículo
    const articulosMap: { [key: string]: ArticuloMasAlquilado } = {}
    
    items?.forEach((item: any) => {
      if (item.articulos) {
        const artId = item.articulos.id
        if (!articulosMap[artId]) {
          articulosMap[artId] = {
            id: artId,
            nombre: item.articulos.nombre,
            codigo: item.articulos.codigo || '',
            cantidad_total: 0,
            ingresos_total: 0,
            categoria: item.articulos.categoria || 'Sin categoría'
          }
        }
        articulosMap[artId].cantidad_total += item.cantidad || 0
        articulosMap[artId].ingresos_total += (item.cantidad || 0) * (item.precio_unitario || 0)
      }
    })

    // Convertir a array y ordenar
    const resultado = Object.values(articulosMap)
      .sort((a, b) => b.cantidad_total - a.cantidad_total)
      .slice(0, limite)

    return { success: true, data: resultado }
  } catch (error: any) {
    registrarErrorServidor("Error obteniendo artículos más alquilados:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// CLIENTES TOP
// ============================================

export async function getClientesTop(limite: number = 10): Promise<{ success: boolean; data?: ClienteTop[]; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const mockData: ClienteTop[] = [
      { id: "1", nombre: "Eventos Madrid S.L.", tipo: "empresa", total_pedidos: 24, total_facturado: 12500, ultimo_pedido: "2024-12-15" },
      { id: "2", nombre: "Juan García López", tipo: "particular", total_pedidos: 8, total_facturado: 3200, ultimo_pedido: "2024-12-10" },
      { id: "3", nombre: "Bodas & Celebraciones", tipo: "empresa", total_pedidos: 18, total_facturado: 9800, ultimo_pedido: "2024-12-18" },
      { id: "4", nombre: "María Fernández", tipo: "particular", total_pedidos: 5, total_facturado: 1800, ultimo_pedido: "2024-11-28" },
      { id: "5", nombre: "Catering Deluxe", tipo: "empresa", total_pedidos: 32, total_facturado: 15600, ultimo_pedido: "2024-12-20" },
    ]
    return { success: true, data: mockData }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener pedidos con clientes
    const { data: pedidos, error } = await supabase
      .from("pedidos")
      .select(`
        id,
        total,
        created_at,
        cliente_id,
        clientes (
          id,
          nombre,
          tipo
        )
      `)

    if (error) throw error

    // Agrupar por cliente
    const clientesMap: { [key: string]: ClienteTop } = {}
    
    pedidos?.forEach((pedido: any) => {
      if (pedido.clientes) {
        const clienteId = pedido.clientes.id
        if (!clientesMap[clienteId]) {
          clientesMap[clienteId] = {
            id: clienteId,
            nombre: pedido.clientes.nombre,
            tipo: pedido.clientes.tipo || 'particular',
            total_pedidos: 0,
            total_facturado: 0,
            ultimo_pedido: pedido.created_at
          }
        }
        clientesMap[clienteId].total_pedidos += 1
        clientesMap[clienteId].total_facturado += pedido.total || 0
        if (pedido.created_at > clientesMap[clienteId].ultimo_pedido) {
          clientesMap[clienteId].ultimo_pedido = pedido.created_at
        }
      }
    })

    // Convertir a array y ordenar por facturado
    const resultado = Object.values(clientesMap)
      .sort((a, b) => b.total_facturado - a.total_facturado)
      .slice(0, limite)

    return { success: true, data: resultado }
  } catch (error: any) {
    registrarErrorServidor("Error obteniendo clientes top:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// INFORME DE INVENTARIO
// ============================================

export async function getInformeInventario(): Promise<{ success: boolean; data?: InformeInventario; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return {
      success: true,
      data: {
        totalArticulos: 234,
        articulosDisponibles: 189,
        articulosAlquilados: 38,
        articulosMantenimiento: 7,
        valorInventario: 125000,
        categorias: [
          { nombre: "Carpas", cantidad: 25, disponibles: 18 },
          { nombre: "Mobiliario", cantidad: 150, disponibles: 120 },
          { nombre: "Textil", cantidad: 45, disponibles: 40 },
          { nombre: "Equipamiento", cantidad: 14, disponibles: 11 },
        ]
      }
    }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data: articulos, error } = await supabase
      .from("articulos")
      .select("id, nombre, categoria, stock_total, stock_disponible, precio_base, estado")

    if (error) throw error

    const totalArticulos = articulos?.reduce((sum, a) => sum + (a.stock_total || 1), 0) || 0
    const articulosDisponibles = articulos?.reduce((sum, a) => sum + (a.stock_disponible || 0), 0) || 0
    const articulosAlquilados = totalArticulos - articulosDisponibles
    const articulosMantenimiento = articulos?.filter(a => a.estado === 'mantenimiento').length || 0
    const valorInventario = articulos?.reduce((sum, a) => sum + ((a.stock_total || 1) * (a.precio_base || 0)), 0) || 0

    // Agrupar por categoría
    const categoriasMap: { [key: string]: { cantidad: number; disponibles: number } } = {}
    articulos?.forEach(a => {
      const cat = a.categoria || 'Sin categoría'
      if (!categoriasMap[cat]) {
        categoriasMap[cat] = { cantidad: 0, disponibles: 0 }
      }
      categoriasMap[cat].cantidad += a.stock_total || 1
      categoriasMap[cat].disponibles += a.stock_disponible || 0
    })

    const categorias = Object.entries(categoriasMap).map(([nombre, datos]) => ({
      nombre,
      cantidad: datos.cantidad,
      disponibles: datos.disponibles
    })).sort((a, b) => b.cantidad - a.cantidad)

    return {
      success: true,
      data: {
        totalArticulos,
        articulosDisponibles,
        articulosAlquilados,
        articulosMantenimiento,
        valorInventario,
        categorias
      }
    }
  } catch (error: any) {
    registrarErrorServidor("Error obteniendo informe de inventario:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// RESUMEN POR PERÍODO
// ============================================

export async function getResumenPeriodo(
  periodo: 'este-mes' | 'mes-anterior' | 'trimestre' | 'año' | 'personalizado',
  fechaInicio?: string,
  fechaFin?: string
): Promise<{ success: boolean; data?: ResumenPeriodo; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const now = new Date()
  let inicio: Date
  let fin: Date
  let periodoNombre: string

  switch (periodo) {
    case 'este-mes':
      inicio = new Date(now.getFullYear(), now.getMonth(), 1)
      fin = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
      periodoNombre = `${now.toLocaleString('es', { month: 'long' })} ${now.getFullYear()}`
      break
    case 'mes-anterior':
      inicio = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      fin = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59)
      periodoNombre = `${new Date(now.getFullYear(), now.getMonth() - 1).toLocaleString('es', { month: 'long' })} ${now.getFullYear()}`
      break
    case 'trimestre':
      const trimestre = Math.floor(now.getMonth() / 3)
      inicio = new Date(now.getFullYear(), trimestre * 3, 1)
      fin = new Date(now.getFullYear(), trimestre * 3 + 3, 0, 23, 59, 59)
      periodoNombre = `Q${trimestre + 1} ${now.getFullYear()}`
      break
    case 'año':
      inicio = new Date(now.getFullYear(), 0, 1)
      fin = new Date(now.getFullYear(), 11, 31, 23, 59, 59)
      periodoNombre = `Año ${now.getFullYear()}`
      break
    case 'personalizado':
      inicio = fechaInicio ? new Date(fechaInicio) : new Date(now.getFullYear(), now.getMonth(), 1)
      fin = fechaFin ? new Date(fechaFin) : now
      periodoNombre = `${inicio.toLocaleDateString('es')} - ${fin.toLocaleDateString('es')}`
      break
    default:
      inicio = new Date(now.getFullYear(), now.getMonth(), 1)
      fin = now
      periodoNombre = 'Este mes'
  }

  if (!shouldUseSupabase()) {
    return {
      success: true,
      data: {
        periodo: periodoNombre,
        fechaInicio: inicio.toISOString(),
        fechaFin: fin.toISOString(),
        totalFacturado: 12450,
        totalPedidos: 45,
        ticketMedio: 276.67,
        comparativaAnterior: {
          facturado: 18,
          pedidos: 12
        }
      }
    }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Facturas del período actual
    const { data: facturas, error } = await supabase
      .from("facturas")
      .select("total")
      .gte("created_at", inicio.toISOString())
      .lte("created_at", fin.toISOString())
      .eq("estado", "emitida")

    if (error) throw error

    // Pedidos del período actual
    const { data: pedidos } = await supabase
      .from("pedidos")
      .select("id")
      .gte("created_at", inicio.toISOString())
      .lte("created_at", fin.toISOString())

    const totalFacturado = facturas?.reduce((sum, f) => sum + (f.total || 0), 0) || 0
    const totalPedidos = pedidos?.length || 0
    const ticketMedio = totalPedidos > 0 ? Math.round((totalFacturado / totalPedidos) * 100) / 100 : 0

    // Calcular período anterior para comparativa
    const duracion = fin.getTime() - inicio.getTime()
    const inicioAnterior = new Date(inicio.getTime() - duracion)
    const finAnterior = new Date(inicio.getTime() - 1)

    const { data: facturasAnteriores } = await supabase
      .from("facturas")
      .select("total")
      .gte("created_at", inicioAnterior.toISOString())
      .lte("created_at", finAnterior.toISOString())
      .eq("estado", "emitida")

    const { data: pedidosAnteriores } = await supabase
      .from("pedidos")
      .select("id")
      .gte("created_at", inicioAnterior.toISOString())
      .lte("created_at", finAnterior.toISOString())

    const totalAnterior = facturasAnteriores?.reduce((sum, f) => sum + (f.total || 0), 0) || 0
    const pedidosAnterior = pedidosAnteriores?.length || 0

    const comparativaFacturado = totalAnterior > 0 
      ? Math.round(((totalFacturado - totalAnterior) / totalAnterior) * 100) 
      : 0
    const comparativaPedidos = pedidosAnterior > 0 
      ? Math.round(((totalPedidos - pedidosAnterior) / pedidosAnterior) * 100) 
      : 0

    return {
      success: true,
      data: {
        periodo: periodoNombre,
        fechaInicio: inicio.toISOString(),
        fechaFin: fin.toISOString(),
        totalFacturado,
        totalPedidos,
        ticketMedio,
        comparativaAnterior: {
          facturado: comparativaFacturado,
          pedidos: comparativaPedidos
        }
      }
    }
  } catch (error: any) {
    registrarErrorServidor("Error obteniendo resumen del período:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// EXPORTAR INFORME
// ============================================

export async function exportarInforme(
  tipo: 'ventas' | 'inventario' | 'clientes' | 'completo',
  periodo: 'este-mes' | 'mes-anterior' | 'trimestre' | 'año'
): Promise<{ success: boolean; data?: any; error?: string }> {
  const __auth = await exigirModulo("informes", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  try {
    let datos: any = {}

    if (tipo === 'ventas' || tipo === 'completo') {
      const resumen = await getResumenPeriodo(periodo)
      const ingresosMes = await getIngresosPorMes()
      datos.ventas = { resumen: resumen.data, ingresosMensuales: ingresosMes.data }
    }

    if (tipo === 'inventario' || tipo === 'completo') {
      const inventario = await getInformeInventario()
      const articulos = await getArticulosMasAlquilados(20)
      datos.inventario = { resumen: inventario.data, topArticulos: articulos.data }
    }

    if (tipo === 'clientes' || tipo === 'completo') {
      const clientes = await getClientesTop(20)
      datos.clientes = { topClientes: clientes.data }
    }

    if (tipo === 'completo') {
      const estadisticas = await getEstadisticasGenerales()
      datos.estadisticasGenerales = estadisticas.data
    }

    return { success: true, data: datos }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

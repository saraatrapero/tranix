"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo } from "@/lib/auth-helpers"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

// ============================================
// TIPOS
// ============================================

export interface MovimientoArticulo {
  id: string
  articulo_id: string
  entidad_id?: string
  tipo: 'venta' | 'baja' | 'perdida' | 'donacion'
  cantidad: number
  precio_venta?: number
  motivo: string
  fecha: string
  cliente_id?: string
  cliente_nombre?: string
  notas?: string
  created_at: string
  // Datos calculados
  articulo_nombre?: string
  articulo_codigo?: string
  coste_original?: number
  amortizacion_acumulada?: number
  beneficio_perdida?: number
}

export interface ResumenVentasBajas {
  total_ventas: number
  total_bajas: number
  ingresos_ventas: number
  perdidas_bajas: number
  beneficio_neto: number
  articulos_vendidos: number
  articulos_dados_baja: number
}

// ============================================
// OBTENER ARTÍCULOS DISPONIBLES PARA VENTA/BAJA
// ============================================

export async function getArticulosParaVentaBaja(params?: {
  search?: string
  categoria?: string
  soloAmortizados?: boolean
}) {
  const __auth = await exigirModulo(["inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    let query = supabase
      .from("articulos")
      .select(`
        id,
        codigo,
        nombre,
        descripcion,
        categoria,
        stock_total,
        stock_disponible,
        precio_dia,
        coste_compra,
        coste_total,
        amortizacion,
        veces_alquilado,
        fecha_compra,
        imagenes,
        activo,
        entidades_articulos (
          id,
          codigo_unico,
          estado,
          notas
        )
      `)
      .eq("activo", true)
      .gt("stock_disponible", 0)
      .order("nombre")

    if (params?.search) {
      query = query.or(`nombre.ilike.%${params.search}%,codigo.ilike.%${params.search}%`)
    }

    if (params?.categoria && params.categoria !== "todas") {
      query = query.eq("categoria", params.categoria)
    }

    const { data, error } = await query

    if (error) throw error

    // Calcular amortización para cada artículo
    const articulosConCalculo = (data || []).map(art => {
      const costeOriginal = art.coste_total || art.coste_compra || 0
      const amortizacionAcumulada = art.amortizacion || 0
      const porcentajeAmortizado = costeOriginal > 0 ? (amortizacionAcumulada / costeOriginal) * 100 : 0
      const valorResidual = Math.max(0, costeOriginal - amortizacionAcumulada)
      
      return {
        ...art,
        coste_original: costeOriginal,
        amortizacion_acumulada: amortizacionAcumulada,
        porcentaje_amortizado: porcentajeAmortizado,
        valor_residual: valorResidual,
        esta_amortizado: porcentajeAmortizado >= 100,
        entidades: art.entidades_articulos?.filter((e: any) => e.estado === 'disponible') || []
      }
    })

    // Filtrar por amortizados si se especifica
    const resultado = params?.soloAmortizados
      ? articulosConCalculo.filter(a => a.esta_amortizado)
      : articulosConCalculo

    return { success: true, data: resultado }
  } catch (error: any) {
    registrarErrorServidor("[getArticulosParaVentaBaja] Error:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// REGISTRAR VENTA DE ARTÍCULO
// ============================================

export async function registrarVentaArticulo(params: {
  articulo_id: string
  entidad_id?: string
  cantidad: number
  precio_venta: number
  cliente_id?: string
  cliente_nombre?: string
  fecha?: string
  notas?: string
}) {
  const __auth = await exigirModulo(["inventario", "articulos"], "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const fecha = params.fecha || new Date().toISOString().split('T')[0]

    // 1. Obtener información del artículo
    const { data: articulo, error: artError } = await supabase
      .from("articulos")
      .select("id, codigo, nombre, stock_disponible, stock_total, coste_compra, coste_total, amortizacion")
      .eq("id", params.articulo_id)
      .single()

    if (artError || !articulo) {
      throw new Error("Artículo no encontrado")
    }

    if (articulo.stock_disponible < params.cantidad) {
      throw new Error(`Stock insuficiente. Disponible: ${articulo.stock_disponible}`)
    }

    // 2. Calcular beneficio/pérdida
    const costeUnitario = (articulo.coste_total || articulo.coste_compra || 0) / (articulo.stock_total || 1)
    const costeVendido = costeUnitario * params.cantidad
    const amortizacionUnitaria = (articulo.amortizacion || 0) / (articulo.stock_total || 1)
    const valorResidual = Math.max(0, costeUnitario - amortizacionUnitaria)
    const beneficioPerdida = params.precio_venta - (valorResidual * params.cantidad)

    // 3. Registrar el movimiento
    const { data: movimiento, error: movError } = await supabase
      .from("movimientos_articulos")
      .insert([{
        articulo_id: params.articulo_id,
        entidad_id: params.entidad_id,
        tipo: 'venta',
        cantidad: params.cantidad,
        precio_venta: params.precio_venta,
        coste_original: costeVendido,
        valor_residual: valorResidual * params.cantidad,
        beneficio_perdida: beneficioPerdida,
        motivo: 'Venta de artículo',
        fecha: fecha,
        cliente_id: params.cliente_id,
        cliente_nombre: params.cliente_nombre,
        notas: params.notas
      }])
      .select()
      .single()

    if (movError) {
      registrarErrorServidor("[registrarVentaArticulo] Error insertando movimiento:", movError)
      // Si la tabla no existe, continuamos sin error
      if (movError.code !== '42P01') {
        throw movError
      }
    }

    // 4. Actualizar stock del artículo
    const nuevoStockDisponible = articulo.stock_disponible - params.cantidad
    const nuevoStockTotal = articulo.stock_total - params.cantidad

    const { error: updateError } = await supabase
      .from("articulos")
      .update({
        stock_disponible: nuevoStockDisponible,
        stock_total: nuevoStockTotal,
        cantidad_total: nuevoStockTotal,
        activo: nuevoStockTotal > 0, // Desactivar si se vende todo
        updated_at: new Date().toISOString()
      })
      .eq("id", params.articulo_id)

    if (updateError) throw updateError

    // 5. Si hay entidad específica, marcarla como vendida
    if (params.entidad_id) {
      await supabase
        .from("entidades_articulos")
        .update({ 
          estado: 'vendido',
          notas: `Vendido el ${fecha}. ${params.notas || ''}`
        })
        .eq("id", params.entidad_id)
    }

    // 6. Registrar en contabilidad (ingreso por venta)
    await registrarMovimientoContable({
      tipo: 'ingreso',
      concepto: `Venta de artículo: ${articulo.nombre} (${articulo.codigo})`,
      importe: params.precio_venta,
      fecha: fecha,
      referencia_tipo: 'venta_articulo',
      referencia_id: movimiento?.id || params.articulo_id
    })

    revalidatePath("/venta-articulos")
    revalidatePath("/articulos")
    revalidatePath("/contabilidad")
    revalidatePath("/inventario")

    return { 
      success: true, 
      data: {
        movimiento,
        beneficio_perdida: beneficioPerdida,
        nuevo_stock: nuevoStockTotal
      }
    }
  } catch (error: any) {
    registrarErrorServidor("[registrarVentaArticulo] Error:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// REGISTRAR BAJA DE ARTÍCULO
// ============================================

export async function registrarBajaArticulo(params: {
  articulo_id: string
  entidad_id?: string
  cantidad: number
  tipo_baja: 'baja' | 'perdida' | 'donacion' | 'rotura'
  motivo: string
  fecha?: string
  notas?: string
}) {
  const __auth = await exigirModulo(["inventario", "articulos"], "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const fecha = params.fecha || new Date().toISOString().split('T')[0]

    // 1. Obtener información del artículo
    const { data: articulo, error: artError } = await supabase
      .from("articulos")
      .select("id, codigo, nombre, stock_disponible, stock_total, coste_compra, coste_total, amortizacion")
      .eq("id", params.articulo_id)
      .single()

    if (artError || !articulo) {
      throw new Error("Artículo no encontrado")
    }

    if (articulo.stock_disponible < params.cantidad) {
      throw new Error(`Stock insuficiente. Disponible: ${articulo.stock_disponible}`)
    }

    // 2. Calcular pérdida
    const costeUnitario = (articulo.coste_total || articulo.coste_compra || 0) / (articulo.stock_total || 1)
    const costeArticulo = costeUnitario * params.cantidad
    const amortizacionUnitaria = (articulo.amortizacion || 0) / (articulo.stock_total || 1)
    const valorResidual = Math.max(0, costeUnitario - amortizacionUnitaria)
    const perdida = valorResidual * params.cantidad

    // 3. Registrar el movimiento
    const { data: movimiento, error: movError } = await supabase
      .from("movimientos_articulos")
      .insert([{
        articulo_id: params.articulo_id,
        entidad_id: params.entidad_id,
        tipo: params.tipo_baja,
        cantidad: params.cantidad,
        precio_venta: 0,
        coste_original: costeArticulo,
        valor_residual: valorResidual * params.cantidad,
        beneficio_perdida: -perdida, // Negativo porque es pérdida
        motivo: params.motivo,
        fecha: fecha,
        notas: params.notas
      }])
      .select()
      .single()

    if (movError && movError.code !== '42P01') {
      registrarErrorServidor("[registrarBajaArticulo] Error insertando movimiento:", movError)
    }

    // 4. Actualizar stock del artículo
    const nuevoStockDisponible = articulo.stock_disponible - params.cantidad
    const nuevoStockTotal = articulo.stock_total - params.cantidad

    const { error: updateError } = await supabase
      .from("articulos")
      .update({
        stock_disponible: nuevoStockDisponible,
        stock_total: nuevoStockTotal,
        cantidad_total: nuevoStockTotal,
        activo: nuevoStockTotal > 0,
        updated_at: new Date().toISOString()
      })
      .eq("id", params.articulo_id)

    if (updateError) throw updateError

    // 5. Si hay entidad específica, marcarla según el tipo
    if (params.entidad_id) {
      await supabase
        .from("entidades_articulos")
        .update({ 
          estado: params.tipo_baja,
          notas: `${params.tipo_baja} el ${fecha}. Motivo: ${params.motivo}. ${params.notas || ''}`
        })
        .eq("id", params.entidad_id)
    }

    // 6. Registrar en contabilidad (pérdida)
    if (perdida > 0) {
      await registrarMovimientoContable({
        tipo: 'gasto',
        concepto: `Baja de artículo (${params.tipo_baja}): ${articulo.nombre} (${articulo.codigo}) - ${params.motivo}`,
        importe: perdida,
        fecha: fecha,
        referencia_tipo: 'baja_articulo',
        referencia_id: movimiento?.id || params.articulo_id
      })
    }

    revalidatePath("/venta-articulos")
    revalidatePath("/articulos")
    revalidatePath("/contabilidad")
    revalidatePath("/inventario")

    return { 
      success: true, 
      data: {
        movimiento,
        perdida: perdida,
        nuevo_stock: nuevoStockTotal
      }
    }
  } catch (error: any) {
    registrarErrorServidor("[registrarBajaArticulo] Error:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// OBTENER HISTORIAL DE MOVIMIENTOS
// ============================================

export async function getHistorialMovimientos(params?: {
  articulo_id?: string
  tipo?: 'venta' | 'baja' | 'perdida' | 'donacion' | 'rotura'
  fecha_desde?: string
  fecha_hasta?: string
  limit?: number
}) {
  const __auth = await exigirModulo(["inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    let query = supabase
      .from("movimientos_articulos")
      .select(`
        *,
        articulos (
          id,
          codigo,
          nombre,
          categoria,
          imagenes
        )
      `)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })

    if (params?.articulo_id) {
      query = query.eq("articulo_id", params.articulo_id)
    }

    if (params?.tipo) {
      query = query.eq("tipo", params.tipo)
    }

    if (params?.fecha_desde) {
      query = query.gte("fecha", params.fecha_desde)
    }

    if (params?.fecha_hasta) {
      query = query.lte("fecha", params.fecha_hasta)
    }

    if (params?.limit) {
      query = query.limit(params.limit)
    }

    const { data, error } = await query

    if (error) {
      // Si la tabla no existe, devolver array vacío
      if (error.code === '42P01') {
        return { success: true, data: [] }
      }
      throw error
    }

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[getHistorialMovimientos] Error:", error)
    return { success: false, error: error.message, data: [] }
  }
}

// ============================================
// OBTENER RESUMEN DE VENTAS Y BAJAS
// ============================================

export async function getResumenVentasBajas(params?: {
  fecha_desde?: string
  fecha_hasta?: string
}) {
  const __auth = await exigirModulo(["inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    let query = supabase
      .from("movimientos_articulos")
      .select("tipo, cantidad, precio_venta, beneficio_perdida")

    if (params?.fecha_desde) {
      query = query.gte("fecha", params.fecha_desde)
    }

    if (params?.fecha_hasta) {
      query = query.lte("fecha", params.fecha_hasta)
    }

    const { data, error } = await query

    if (error) {
      if (error.code === '42P01') {
        return { 
          success: true, 
          data: {
            total_ventas: 0,
            total_bajas: 0,
            ingresos_ventas: 0,
            perdidas_bajas: 0,
            beneficio_neto: 0,
            articulos_vendidos: 0,
            articulos_dados_baja: 0
          }
        }
      }
      throw error
    }

    const movimientos = data || []

    const ventas = movimientos.filter(m => m.tipo === 'venta')
    const bajas = movimientos.filter(m => m.tipo !== 'venta')

    const resumen: ResumenVentasBajas = {
      total_ventas: ventas.length,
      total_bajas: bajas.length,
      ingresos_ventas: ventas.reduce((sum, v) => sum + (v.precio_venta || 0), 0),
      perdidas_bajas: Math.abs(bajas.reduce((sum, b) => sum + (b.beneficio_perdida || 0), 0)),
      beneficio_neto: movimientos.reduce((sum, m) => sum + (m.beneficio_perdida || 0), 0),
      articulos_vendidos: ventas.reduce((sum, v) => sum + (v.cantidad || 0), 0),
      articulos_dados_baja: bajas.reduce((sum, b) => sum + (b.cantidad || 0), 0)
    }

    return { success: true, data: resumen }
  } catch (error: any) {
    registrarErrorServidor("[getResumenVentasBajas] Error:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// HELPER: REGISTRAR MOVIMIENTO CONTABLE
// ============================================

async function registrarMovimientoContable(params: {
  tipo: 'ingreso' | 'gasto'
  concepto: string
  importe: number
  fecha: string
  referencia_tipo?: string
  referencia_id?: string
}) {
  const supabase = createAdminClient()
  if (!supabase) return

  try {
    // Intentar insertar en tabla de movimientos contables
    await supabase
      .from("movimientos_contables")
      .insert([{
        tipo: params.tipo,
        concepto: params.concepto,
        importe: params.importe,
        fecha: params.fecha,
        referencia_tipo: params.referencia_tipo,
        referencia_id: params.referencia_id,
        estado: 'registrado'
      }])
  } catch (error) {
    // Silenciar error si la tabla no existe
    logger.log("[registrarMovimientoContable] Tabla puede no existir:", error)
  }
}

// ============================================
// OBTENER CATEGORÍAS DE ARTÍCULOS
// ============================================

export async function getCategoriasArticulos() {
  const __auth = await exigirModulo(["inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("articulos")
      .select("categoria")
      .not("categoria", "is", null)

    if (error) throw error

    // Obtener categorías únicas
    const categorias = [...new Set((data || []).map(d => d.categoria).filter(Boolean))]

    return { success: true, data: categorias }
  } catch (error: any) {
    registrarErrorServidor("[getCategoriasArticulos] Error:", error)
    return { success: false, error: error.message, data: [] }
  }
}

"use server"

import { createServerClient, createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { revalidatePath } from "next/cache"
import { planDeExtra } from "@/lib/limpieza-plan"
import { recalcularTotalesReservaPublic, recalcularTotalesPedidoPublic } from "./extras-actions"
import { diasAlquiler, importeLinea } from "@/lib/importes"

// ============================================
// GESTIÓN DE RESERVAS (provisionales)
// ============================================

/**
 * Obtener todas las reservas con filtros
 */
export async function getReservas(filters?: { 
  estado?: string
  fecha_inicio?: string
  fecha_fin?: string
  search?: string 
}) {
  const __auth = await exigirModulo("reservas", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  if (!shouldUseSupabase()) {
    return { success: true, data: [] }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    let query = supabase
      .from("reservas")
      .select("*, items_reserva(*), extras_reserva(*)")
      .order("created_at", { ascending: false })

    if (filters?.estado && filters.estado !== "todas") {
      query = query.eq("estado", filters.estado)
    }

    if (filters?.fecha_inicio) {
      query = query.gte("fecha_inicio", filters.fecha_inicio)
    }

    if (filters?.fecha_fin) {
      query = query.lte("fecha_fin", filters.fecha_fin)
    }

    if (filters?.search) {
      query = query.or(
        `numero_reserva.ilike.%${filters.search}%,cliente_nombre.ilike.%${filters.search}%,cliente_email.ilike.%${filters.search}%,nombre_evento.ilike.%${filters.search}%`
      )
    }

    const { data, error } = await query

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    console.error("[Reservas] Error obteniendo reservas:", error)
    return { success: false, data: [], error: error.message }
  }
}

/**
 * Obtener una reserva por ID
 */
export async function getReservaById(id: string) {
  const __auth = await exigirModulo("reservas", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const supabase = createServerClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("reservas")
      .select(`
        *,
        items:items_reserva(
          *,
          articulos!inner(codigo, nombre)
        )
      `)
      .eq("id", id)
      .single()

    if (error) {
      console.error("[Reservas] Error obteniendo reserva:", error)
      throw error
    }

    // Obtener extras de la reserva
    const { data: extras, error: extrasError } = await supabase
      .from("extras_reserva")
      .select("*")
      .eq("reserva_id", id)

    if (extrasError) {
      console.error("[Reservas] Error obteniendo extras:", extrasError)
    }

    return { 
      success: true, 
      data: {
        ...data,
        extras: extras || []
      }
    }
  } catch (error: any) {
    console.error("[Reservas] Error obteniendo reserva por ID:", error)
    return { success: false, error: error.message || "Error al obtener reserva" }
  }
}

/**
 * Actualizar una reserva existente
 */
export async function updateReserva(id: string, datos: {
  estado?: string
  notas?: string
  fecha_inicio?: string
  fecha_fin?: string
  cliente_nombre?: string
  cliente_email?: string
  cliente_telefono?: string
  calle?: string
  codigo_postal?: string
  ciudad?: string
  nombre_evento?: string
  items?: Array<{
    id: string
    cantidad: number
  }>
}) {
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    // 1. Actualizar datos de la reserva
    const { items, ...datosReserva } = datos
    
    const { data, error } = await adminClient
      .from("reservas")
      .update({
        ...datosReserva,
        updated_at: new Date().toISOString()
      })
      .eq("id", id)
      .select()
      .single()

    if (error) {
      console.error("[Reservas] Error actualizando reserva:", error)
      throw error
    }

    // 2. Si se proporcionaron items, actualizar sus cantidades
    if (items && items.length > 0) {
      for (const item of items) {
        const { error: itemError } = await adminClient
          .from("items_reserva")
          .update({ cantidad: item.cantidad })
          .eq("id", item.id)

        if (itemError) {
          console.error("[Reservas] Error actualizando item:", itemError)
          throw itemError
        }
      }
    }

    // Si cambian cantidades o fechas, cambian los importes
    if (items?.length || datos.fecha_inicio || datos.fecha_fin) await recalcularTotalesReservaPublic(id)

    console.log("[Reservas] Reserva actualizada exitosamente:", id)
    revalidatePath("/reservas")
    revalidatePath(`/reservas/${id}`)
    
    return { success: true, data }
  } catch (error: any) {
    console.error("[Reservas] Error actualizando reserva:", error)
    return { success: false, error: error.message || "Error al actualizar reserva" }
  }
}

/**
 * Eliminar un item de una reserva
 */
export async function eliminarItemReserva(itemId: string, reservaId: string) {
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    // Verificar que la reserva tenga más de un item
    const { data: items } = await adminClient
      .from("items_reserva")
      .select("id")
      .eq("reserva_id", reservaId)

    if (items && items.length <= 1) {
      return { 
        success: false, 
        error: "No se puede eliminar el último artículo de la reserva" 
      }
    }

    const { error } = await adminClient
      .from("items_reserva")
      .delete()
      .eq("id", itemId)

    if (error) throw error

    revalidatePath("/reservas")
    revalidatePath(`/reservas/${reservaId}`)
    
    // Recalcular totales después de eliminar item
    await recalcularTotalesReservaPublic(reservaId)
    
    return { success: true }
  } catch (error: any) {
    console.error("[Reservas] Error eliminando item:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Agregar un item a una reserva existente
 */
export async function agregarItemReserva(reservaId: string, item: {
  articulo_id: string
  articulo_codigo: string
  articulo_nombre: string
  cantidad: number
  precio_unitario: number
}) {
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    const { data, error } = await adminClient
      .from("items_reserva")
      .insert({
        reserva_id: reservaId,
        articulo_id: item.articulo_id,
        articulo_codigo: item.articulo_codigo,
        articulo_nombre: item.articulo_nombre,
        cantidad: item.cantidad,
        precio_unitario: item.precio_unitario,
        subtotal: item.cantidad * item.precio_unitario
      })
      .select()
      .single()

    if (error) throw error

    revalidatePath("/reservas")
    revalidatePath(`/reservas/${reservaId}`)
    
    // Recalcular totales después de agregar item
    await recalcularTotalesReservaPublic(reservaId)
    
    return { success: true, data }
  } catch (error: any) {
    console.error("[Reservas] Error agregando item:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Crear una nueva reserva
 */
export async function createReserva(formData: {
  cliente_id?: string
  cliente_nombre: string
  cliente_email: string
  cliente_telefono?: string
  cliente_empresa?: string
  cliente_nif?: string
  fecha_inicio: string
  fecha_fin: string
  nombre_evento?: string
  calle?: string
  codigo_postal?: string
  ciudad?: string
  items: Array<{
    articulo_id: string
    articulo_codigo: string
    articulo_nombre: string
    cantidad: number
    precio_unitario: number
    tipo_facturacion?: string
    unidad_facturacion?: string
  }>
  extras?: Array<{
    limpieza_frecuencia?: string
    limpieza_fechas?: string[] | null
    tipo_extra_id?: string
    nombre: string
    descripcion?: string
    tipo_calculo: 'fijo' | 'por_dia' | 'por_articulo'
    precio_unitario: number
    cantidad: number
  }>
  notas?: string
  dias_expiracion?: number // Días hasta que expire la reserva
}) {
  const __auth = await exigirModulo("reservas", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    console.error("[Reservas] Supabase no está habilitado. NEXT_PUBLIC_USE_SUPABASE_TABLES =", process.env.NEXT_PUBLIC_USE_SUPABASE_TABLES)
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    console.error("[Reservas] No se pudo crear adminClient")
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    console.log("[Reservas] Iniciando creación de reserva...")
    
    // Generar número de reserva
    const { data: numeroData, error: numeroError } = await adminClient
      .rpc('generar_numero_reserva')

    if (numeroError) {
      console.error("[Reservas] Error generando número:", numeroError)
      // Fallback: generar manualmente
      const timestamp = Date.now()
      const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
      var numero_reserva = `RES-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${random}`
      console.log("[Reservas] Número generado manualmente:", numero_reserva)
    } else {
      numero_reserva = numeroData
      console.log("[Reservas] Número generado por función:", numero_reserva)
    }

    // Calcular días de alquiler para el cálculo de precios
    const dias = diasAlquiler(formData.fecha_inicio, formData.fecha_fin)
    console.log("[Reservas] Días calculados:", dias)

    // Convertir fechas para cálculos de fines de semana
    const fechaInicioDate = new Date(formData.fecha_inicio)
    const fechaFinDate = new Date(formData.fecha_fin)

    // Calcular totales considerando el tipo de facturación de cada artículo
    const subtotal = formData.items.reduce(
      (sum, item) => {
        return sum + importeLinea(item, fechaInicioDate, fechaFinDate)
      },
      0
    )
    const iva = subtotal * 0.21 // 21% IVA
    const total = subtotal + iva

    // Calcular fecha de expiración
    const diasExpiracion = formData.dias_expiracion || 7 // Por defecto 7 días
    const fechaExpiracion = new Date()
    fechaExpiracion.setDate(fechaExpiracion.getDate() + diasExpiracion)

    // Crear reserva
    console.log("[Reservas] Insertando reserva en BD...", {
      numero_reserva,
      cliente_nombre: formData.cliente_nombre,
      fecha_inicio: formData.fecha_inicio,
      fecha_fin: formData.fecha_fin,
      total
    })
    
    const { data: reserva, error: reservaError } = await adminClient
      .from("reservas")
      .insert({
        numero_reserva,
        cliente_id: formData.cliente_id,
        cliente_nombre: formData.cliente_nombre,
        cliente_email: formData.cliente_email,
        cliente_telefono: formData.cliente_telefono,
        cliente_empresa: formData.cliente_empresa,
        cliente_nif: formData.cliente_nif,
        fecha_inicio: formData.fecha_inicio,
        fecha_fin: formData.fecha_fin,
        fecha_expiracion: fechaExpiracion.toISOString(),
        nombre_evento: formData.nombre_evento,
        calle: formData.calle,
        codigo_postal: formData.codigo_postal,
        ciudad: formData.ciudad,
        estado: 'provisional',
        subtotal,
        iva,
        total,
        notas: formData.notas,
      })
      .select()
      .single()

    if (reservaError) {
      console.error("[Reservas] Error insertando reserva:", reservaError)
      throw reservaError
    }

    console.log("[Reservas] Reserva insertada con ID:", reserva.id)

    // Crear items de la reserva
    const itemsData = formData.items.map(item => {
      return {
        reserva_id: reserva.id,
        articulo_id: item.articulo_id,
        articulo_codigo: item.articulo_codigo,
        articulo_nombre: item.articulo_nombre,
        cantidad: item.cantidad,
        precio_unitario: item.precio_unitario,
        subtotal: importeLinea(item, fechaInicioDate, fechaFinDate),
        tipo_facturacion: item.tipo_facturacion || 'dia',
        unidad_facturacion: item.unidad_facturacion || 'por día',
      }
    })

    console.log("[Reservas] Insertando", itemsData.length, "items...")

    const { error: itemsError } = await adminClient
      .from("items_reserva")
      .insert(itemsData)

    if (itemsError) {
      console.error("[Reservas] Error insertando items:", itemsError)
      throw itemsError
    }

    console.log("[Reservas] Reserva creada exitosamente:", numero_reserva)
    
    // Procesar extras si existen
    if (formData.extras && formData.extras.length > 0) {
      console.log("[Reservas] Procesando", formData.extras.length, "extras...")
      
      for (const extra of formData.extras) {
        // Calcular subtotal según tipo de cálculo
        let subtotal = 0
        if (extra.tipo_calculo === 'por_dia') {
          subtotal = extra.precio_unitario * extra.cantidad * dias
        } else {
          // 'fijo' o 'por_articulo'
          subtotal = extra.precio_unitario * extra.cantidad
        }
        
        const filaExtra = {
            reserva_id: reserva.id,
          tipo_extra_id: extra.tipo_extra_id,
          nombre: extra.nombre,
          descripcion: extra.descripcion,
          tipo_calculo: extra.tipo_calculo,
          precio_unitario: extra.precio_unitario,
          cantidad: extra.cantidad,
          subtotal,
        }
        const plan = planDeExtra(extra)
        let { data: extraInsertado, error: extraError } = await adminClient.from("extras_reserva").insert({ ...filaExtra, ...plan }).select().single()
        if (extraError && Object.keys(plan).length > 0 && /limpieza_/i.test(extraError.message || "")) {
          // Falta ejecutar scripts/65-limpieza-plan.sql: se guarda el extra sin el plan para no bloquear
          console.warn("[Extras] Sin columnas de plan de limpieza; ejecutar scripts/65-limpieza-plan.sql")
          ;({ data: extraInsertado, error: extraError } = await adminClient.from("extras_reserva").insert(filaExtra).select().single())
        }

        if (extraError) {
          console.error("[Reservas] Error insertando extra:", extraError)
          throw extraError
        }

        console.log("[Reservas] Extra insertado:", extraInsertado?.nombre)
      }

      // Recalcular totales incluyendo extras
      await recalcularTotalesReservaPublic(reserva.id)
      
      console.log("[Reservas] Totales recalculados con extras")
    }
    
    revalidatePath("/reservas")
    
    return { success: true, data: reserva }
  } catch (error: any) {
    console.error("[Reservas] Error creando reserva:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Convertir una reserva en pedido confirmado
 */
export async function convertirReservaAPedido(reservaId: string) {
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  return convertirReservaAPedidoInterno(reservaId)
}

async function convertirReservaAPedidoInterno(reservaId: string) {
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    // Obtener la reserva con sus items y extras
    const { data: reserva, error: reservaError } = await adminClient
      .from("reservas")
      .select("*, items_reserva(*), extras_reserva(*)")
      .eq("id", reservaId)
      .single()

    if (reservaError) throw reservaError

    if (reserva.estado !== 'provisional') {
      return { success: false, error: "Solo se pueden convertir reservas provisionales" }
    }

    // Generar número de pedido (similar a la reserva)
    const timestamp = Date.now()
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
    const numero_pedido = `PED-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${random}`

    // Calcular días de alquiler
    const dias = diasAlquiler(reserva.fecha_inicio, reserva.fecha_fin)

    // Convertir fechas para cálculos de fines de semana
    const fechaInicioDate = new Date(reserva.fecha_inicio)
    const fechaFinDate = new Date(reserva.fecha_fin)

    // Calcular el total correcto según tipo de facturación de cada item
    const totalConDias = reserva.items_reserva.reduce((sum: number, item: any) => {
      return sum + importeLinea(item, fechaInicioDate, fechaFinDate)
    }, 0)

    // Calcular IVA (21%)
    const subtotal = totalConDias / 1.21
    const iva = totalConDias - subtotal

    console.log('[Reservas] Convirtiendo reserva a pedido:', {
      reserva_id: reservaId,
      fecha_inicio: reserva.fecha_inicio,
      fecha_fin: reserva.fecha_fin,
      dias,
      totalConDias,
      subtotal,
      iva
    })

    // Crear el pedido desde la reserva
    const { data: pedido, error: pedidoError } = await adminClient
      .from("pedidos")
      .insert({
        numero_pedido,
        cliente_id: reserva.cliente_id,
        cliente_nombre: reserva.cliente_nombre,
        cliente_email: reserva.cliente_email,
        cliente_telefono: reserva.cliente_telefono,
        cliente_empresa: reserva.cliente_empresa,
        cliente_nif: reserva.cliente_nif,
        fecha_inicio: reserva.fecha_inicio,
        fecha_fin: reserva.fecha_fin,
        calle: reserva.calle,
        codigo_postal: reserva.codigo_postal,
        ciudad: reserva.ciudad,
        estado: 'confirmado',
        subtotal: subtotal,
        iva: iva,
        total: totalConDias,
        notas: reserva.notas,
        reserva_origen_id: reserva.id,
        tipo_origen: 'desde_reserva',
      })
      .select()
      .single()

    if (pedidoError) throw pedidoError

    console.log('[Reservas] Pedido creado exitosamente:', {
      pedido_id: pedido.id,
      numero_pedido: pedido.numero_pedido,
      fecha_inicio: pedido.fecha_inicio,
      fecha_fin: pedido.fecha_fin,
      total: pedido.total
    })

    // Copiar items de la reserva al pedido con subtotal correcto según tipo de facturación
    const itemsPedido = reserva.items_reserva.map((item: any) => {
      return {
        pedido_id: pedido.id,
        articulo_id: item.articulo_id,
        articulo_codigo: item.articulo_codigo,
        articulo_nombre: item.articulo_nombre,
        cantidad: item.cantidad,
        precio_unitario: item.precio_unitario,
        subtotal: importeLinea(item, fechaInicioDate, fechaFinDate),
        tipo_facturacion: item.tipo_facturacion || 'dia',
        unidad_facturacion: item.unidad_facturacion || 'por día',
      }
    })

    const { error: itemsError } = await adminClient
      .from("items_pedido")
      .insert(itemsPedido)

    if (itemsError) throw itemsError

    // Copiar extras de la reserva al pedido
    if (reserva.extras_reserva && reserva.extras_reserva.length > 0) {
      const extrasPedido = reserva.extras_reserva.map((extra: any) => ({
        pedido_id: pedido.id,
        tipo_extra_id: extra.tipo_extra_id,
        nombre: extra.nombre,
        descripcion: extra.descripcion,
        tipo_calculo: extra.tipo_calculo,
        precio_unitario: extra.precio_unitario,
        cantidad: extra.cantidad,
        subtotal: extra.subtotal,
        ...(extra.limpieza_frecuencia ? { limpieza_frecuencia: extra.limpieza_frecuencia, limpieza_fechas: extra.limpieza_fechas ?? null } : {}),
      }))

      let { error: extrasError } = await adminClient
        .from("extras_pedido")
        .insert(extrasPedido)

      if (extrasError && /limpieza_/i.test(extrasError.message || "")) {
        ;({ error: extrasError } = await adminClient
          .from("extras_pedido")
          .insert(extrasPedido.map(({ limpieza_frecuencia, limpieza_fechas, ...resto }: any) => resto)))
      }

      if (extrasError) throw extrasError

      console.log("[Reservas] Copiados", extrasPedido.length, "extras de reserva a pedido")
    }

    // Recalcular totales incluyendo extras
    await recalcularTotalesPedidoPublic(pedido.id)

    // Actualizar estado de la reserva
    const { error: updateError } = await adminClient
      .from("reservas")
      .update({
        estado: 'convertida_a_pedido',
        pedido_id: pedido.id,
      })
      .eq("id", reservaId)

    if (updateError) throw updateError

    console.log("[Reservas] Reserva convertida a pedido:", numero_pedido)
    revalidatePath("/reservas")
    revalidatePath("/pedidos")
    
    return { success: true, data: pedido }
  } catch (error: any) {
    console.error("[Reservas] Error convirtiendo reserva:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Cancelar una reserva
 */
export async function cancelarReserva(reservaId: string, motivo?: string) {
  const __auth = await exigirModulo("reservas", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    const { error } = await adminClient
      .from("reservas")
      .update({
        estado: 'cancelada',
        notas: motivo ? `CANCELADA: ${motivo}` : 'CANCELADA',
      })
      .eq("id", reservaId)

    if (error) throw error

    console.log("[Reservas] Reserva cancelada:", reservaId)
    revalidatePath("/reservas")
    
    return { success: true }
  } catch (error: any) {
    console.error("[Reservas] Error cancelando reserva:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Firmar presupuesto de reserva y convertirla en pedido
 */
export async function firmarPresupuestoReserva(reservaId: string, firmaJSON: string) {
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    // Actualizar la reserva con la firma
    const { error: updateError } = await adminClient
      .from("reservas")
      .update({
        firma_cliente: firmaJSON,
        fecha_firma: new Date().toISOString(),
      })
      .eq("id", reservaId)

    if (updateError) throw updateError

    // Convertir la reserva en pedido
    const resultado = await convertirReservaAPedidoInterno(reservaId)
    
    if (!resultado.success) {
      throw new Error(resultado.error || "Error al convertir reserva en pedido")
    }

    console.log("[Reservas] Presupuesto firmado y convertido a pedido:", reservaId)
    revalidatePath("/reservas")
    revalidatePath("/pedidos")
    
    return { success: true, data: resultado.data }
  } catch (error: any) {
    console.error("[Reservas] Error firmando presupuesto:", error)
    return { success: false, error: error.message }
  }
}

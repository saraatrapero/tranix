"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { ivaDeCliente } from "@/lib/iva-server"
import { cuotaIva } from "@/lib/iva"
import { tieneAccesoCodigo } from "@/lib/firma-codigo"
import { registrarEventoFirma } from "@/lib/firma-evidencias"
import { huellaContenidoPresupuesto, registrarFirmaPresupuesto, validarFirmaPresupuesto } from "@/lib/firma-presupuesto"

import { createServerClient, createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { mockStore } from "@/lib/mock-data-store"
import { revalidatePath } from "next/cache"
import { crearAlbaranesPedido } from "./albaranes-actions"
import { planDeExtra } from "@/lib/limpieza-plan"
import { recalcularTotalesPedidoPublic } from "./extras-actions"

/**
 * Calcula el multiplicador según el tipo de facturación
 * - dia, diaCalendario, noche: multiplica por días
 * - hora: días * 24 (horas totales)
 * - evento: precio fijo (no multiplica)
 * - finSemana: multiplicar por número de fines de semana en el período
 * - metro: no multiplica por días (los metros van en cantidad)
 * - mes: no multiplica por días (precio fijo mensual)
 */
function getMultiplicadorDias(
  tipoFacturacion: string, 
  dias: number, 
  fechaInicio?: Date, 
  fechaFin?: Date
): number {
  switch (tipoFacturacion) {
    case 'dia':
    case 'diaCalendario':
    case 'noche':
      return dias
    
    case 'hora':
      return dias * 24
    
    case 'finSemana':
      // Contar número de fines de semana en el período
      if (fechaInicio && fechaFin) {
        return contarFinesDeSemana(fechaInicio, fechaFin)
      }
      // Fallback: estimar 1 fin de semana por cada 7 días
      return Math.max(1, Math.ceil(dias / 7))
    
    case 'mes':
      // Calcular número de meses (cada 30 días = 1 mes)
      return Math.max(1, Math.ceil(dias / 30))
    
    case 'evento':
    case 'metro':
    default:
      // Precio fijo, no multiplicar por días
      return 1
  }
}

/**
 * Cuenta el número de fines de semana (sábado y domingo) en un período
 */
function contarFinesDeSemana(fechaInicio: Date, fechaFin: Date): number {
  let count = 0
  const current = new Date(fechaInicio)
  
  while (current <= fechaFin) {
    const dayOfWeek = current.getDay()
    // 0 = Domingo, 6 = Sábado
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      count++
    }
    current.setDate(current.getDate() + 1)
  }
  
  // Dividir por 2 porque un fin de semana tiene 2 días
  // Redondear hacia arriba para contar fines de semana parciales
  return Math.max(1, Math.ceil(count / 2))
}

export async function getPedidos(filters?: {
  estado?: string
  search?: string
  fechaDesde?: string
  fechaHasta?: string
  id?: string
}) {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  logger.log("[Pedidos] ===== getPedidos() LLAMADO =====", { filters })
  
  if (!shouldUseSupabase()) {
    logger.log("[v0] Usando datos mock para pedidos")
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
    logger.log("[v0] Supabase no disponible, usando mock")
    return { success: true, data: mockStore.getReservas() }
  }

  try {
    logger.log("[Pedidos] Obteniendo pedidos con filtros:", filters)
    
    let query = supabase
      .from("pedidos")
      .select(`
        *,
        items_pedido(*),
        extras_pedido(*),
        usuarios:cliente_id (
          nombre,
          email,
          telefono,
          calle,
          codigo_postal,
          ciudad
        )
      `)
      .order("created_at", { ascending: false })

    if (filters?.estado && filters.estado !== "todos") {
      query = query.eq("estado", filters.estado)
    }

    if (filters?.search) {
      query = query.or(`numero_pedido.ilike.%${filters.search}%,cliente_nombre.ilike.%${filters.search}%,nombre_evento.ilike.%${filters.search}%`)
    }

    if (filters?.fechaDesde) {
      query = query.gte("fecha_inicio", filters.fechaDesde)
    }

    if (filters?.id) {
      query = query.eq("id", filters.id)
    }

    const { data: pedidos, error } = await query

    if (error) {
      registrarErrorServidor("[Pedidos] Error obteniendo pedidos de Supabase:", error)
      return { success: false, error: error.message, data: [] }
    }

    if (!pedidos || pedidos.length === 0) {
      logger.log("[Pedidos] No se encontraron pedidos")
      return { success: true, data: [] }
    }

    logger.log("[Pedidos] Pedidos obtenidos:", pedidos.length)

    logger.log("[Pedidos] Pedidos obtenidos:", pedidos.length)

    // Obtener los items de todos los pedidos
    const pedidoIds = pedidos.map((p: any) => p.id)
    logger.log("[Pedidos] Obteniendo items para", pedidoIds.length, "pedidos...")
    
    const { data: items, error: itemsError } = await supabase
      .from("items_pedido")
      .select("pedido_id, articulo_id, articulo_codigo, articulo_nombre, cantidad, precio_unitario, subtotal")
      .in("pedido_id", pedidoIds)

    if (itemsError) {
      registrarErrorServidor("[Pedidos] Error obteniendo items de pedidos:", itemsError)
    } else {
      logger.log("[Pedidos] Items obtenidos:", items?.length || 0)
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

    logger.log("[Pedidos] Devolviendo", pedidosConArticulos.length, "pedidos con artículos")
    // La firma del presupuesto (imagen, nombre, DNI) solo la ven los administradores
    if (!__auth.usuario.roles?.includes("admin")) {
      for (const p of pedidosConArticulos as any[]) delete p.firma_cliente
    }
    return { success: true, data: pedidosConArticulos }
  } catch (error) {
    registrarErrorServidor("[v0] Error obteniendo pedidos, usando mock:", error)
    return { success: true, data: mockStore.getReservas() }
  }
}

export async function createPedido(formData: {
  cliente_id?: string
  direccion_entrega?: string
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
  nombre_evento?: string
  calle?: string
  codigo_postal?: string
  ciudad?: string
  estado?: string
  notas?: string
  idFiscal?: string
  empresa?: string
  telefono?: string
  email?: string
  articulos?: Array<{ articulo_id: string; cantidad: number; precio_unitario: number; nombre?: string; articulo_codigo?: string; articulo_nombre?: string; tipo_facturacion?: string; unidad_facturacion?: string }>
  items?: Array<{ articulo_id: string; cantidad: number; precio_unitario: number; nombre?: string; articulo_codigo?: string; articulo_nombre?: string; tipo_facturacion?: string; unidad_facturacion?: string }>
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
  total?: number
}) {
  const __auth = await exigirModulo("pedidos", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    logger.log("[v0] Usando datos mock para crear pedido")
    const cliente = mockStore.getClientes().find((c) => c.id === formData.cliente_id)

    const newReserva = mockStore.addReserva({
      numeroPedido: `RES-${new Date().getFullYear()}-${String(mockStore.getReservas().length + 1).padStart(3, "0")}`,
      cliente_id: formData.cliente_id || "",
      cliente: formData.cliente_nombre || cliente?.nombre || "Cliente",
      empresa: formData.empresa || cliente?.empresa,
      telefono: formData.telefono || cliente?.telefono || "",
      email: formData.email || cliente?.email || "",
      fecha_desde: formData.fecha_entrega || "",
      fecha_hasta: formData.fecha_devolucion || "",
      fechaInicio: formData.fecha_entrega || "",
      fechaFin: formData.fecha_devolucion || "",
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
    logger.log("[Pedidos] Iniciando creación de pedido...")
    logger.log("[Pedidos] FormData recibido:", JSON.stringify(formData, null, 2))
    
    const { count } = await supabase.from("pedidos").select("*", { count: "exact", head: true })

    const numeroPedido = `PED-${new Date().getFullYear()}-${String((count || 0) + 1).padStart(4, "0")}`

    // Excluir campos que no van en la tabla pedidos
    const { articulos, items, extras, total, email, telefono, empresa, idFiscal, fecha_devolucion, direccion_entrega, ...pedidoData } =
      formData

    // Usar items si articulos no está presente (compatibilidad con nuevo formato)
    const articulosData = items || articulos || []
    logger.log("[Pedidos] Artículos a procesar:", articulosData.length)

    // Manejar fechas flexiblemente
    const fechaInicio = formData.fecha_inicio || formData.fecha_entrega || formData.fecha_pedido
    const fechaFin = formData.fecha_fin || formData.fecha_devolucion
    
    if (!fechaInicio || !fechaFin) {
      registrarErrorServidor("[Pedidos] Faltan fechas:", { fechaInicio, fechaFin })
      return { success: false, error: "Fechas de inicio y fin son requeridas" }
    }

    const dias = Math.ceil(
      (new Date(fechaFin).getTime() - new Date(fechaInicio).getTime()) /
        (1000 * 60 * 60 * 24),
    )
    logger.log("[Pedidos] Días calculados:", dias)
    
    // Convertir fechas para cálculos de fines de semana
    const fechaInicioDate = new Date(fechaInicio)
    const fechaFinDate = new Date(fechaFin)
    
    // Calcular subtotal considerando el tipo de facturación de cada artículo
    const subtotal = articulosData.reduce((sum, art) => {
      const multiplicador = getMultiplicadorDias(art.tipo_facturacion || 'dia', dias, fechaInicioDate, fechaFinDate)
      return sum + art.cantidad * art.precio_unitario * multiplicador
    }, 0)
    const { tipo: tipoIva } = await ivaDeCliente(formData.cliente_id && formData.cliente_id.trim() !== "" ? formData.cliente_id : null)
    const iva = cuotaIva(subtotal, tipoIva)
    const totalCalculado = subtotal + iva
    
    logger.log("[Pedidos] Totales:", { subtotal, iva, total: totalCalculado })

    // Convertir cliente_id vacío a null para evitar error de UUID
    const clienteId = formData.cliente_id && formData.cliente_id.trim() !== "" ? formData.cliente_id : null

    logger.log("[Pedidos] Insertando pedido en BD...")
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
          nombre_evento: formData.nombre_evento,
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
      registrarErrorServidor("[Pedidos] Error insertando pedido:", pedidoError)
      throw pedidoError
    }

    logger.log("[Pedidos] Pedido insertado con ID:", pedido.id)

    if (articulosData && articulosData.length > 0) {
      logger.log("[Pedidos] Insertando", articulosData.length, "artículos en items_pedido...")
      
      const itemsPedido = articulosData.map((art) => {
        const multiplicador = getMultiplicadorDias(art.tipo_facturacion || 'dia', dias, fechaInicioDate, fechaFinDate)
        return {
          pedido_id: pedido.id,
          articulo_id: art.articulo_id,
          cantidad: art.cantidad,
          precio_unitario: art.precio_unitario,
          subtotal: art.cantidad * art.precio_unitario * multiplicador,
          tipo_facturacion: art.tipo_facturacion || 'dia',
          unidad_facturacion: art.unidad_facturacion || 'por día',
        }
      })

      logger.log("[Pedidos] Items a insertar:", JSON.stringify(itemsPedido, null, 2))

      const { data: insertedItems, error: itemsError } = await supabase.from("items_pedido").insert(itemsPedido).select()

      if (itemsError) {
        registrarErrorServidor("[Pedidos] Error insertando items:", itemsError)
        await supabase.from("pedidos").delete().eq("id", pedido.id)
        throw itemsError
      }

      logger.log("[Pedidos] Items insertados exitosamente:", insertedItems?.length || 0)
    } else {
      logger.warn("[Pedidos] NO HAY ARTÍCULOS PARA INSERTAR!")
    }

    logger.log("[Pedidos] Pedido creado exitosamente:", numeroPedido)
    
    // Procesar extras si existen
    if (extras && extras.length > 0) {
      logger.log("[Pedidos] Procesando", extras.length, "extras...")
      
      for (const extra of extras) {
        // Calcular subtotal según tipo de cálculo
        let subtotal = 0
        if (extra.tipo_calculo === 'por_dia') {
          subtotal = extra.precio_unitario * extra.cantidad * dias
        } else {
          // 'fijo' o 'por_articulo'
          subtotal = extra.precio_unitario * extra.cantidad
        }

        logger.log(`[Pedidos] Insertando extra: ${extra.nombre}, tipo_calculo: ${extra.tipo_calculo}, cantidad: ${extra.cantidad}, precio_unitario: ${extra.precio_unitario}, subtotal calculado: ${subtotal}`)
        
        const filaExtra = {
            pedido_id: pedido.id,
          tipo_extra_id: extra.tipo_extra_id,
          nombre: extra.nombre,
          descripcion: extra.descripcion,
          tipo_calculo: extra.tipo_calculo,
          precio_unitario: extra.precio_unitario,
          cantidad: extra.cantidad,
          subtotal,
        }
        const plan = planDeExtra(extra)
        let { data: extraInsertado, error: extraError } = await supabase.from("extras_pedido").insert({ ...filaExtra, ...plan }).select().single()
        if (extraError && Object.keys(plan).length > 0 && /limpieza_/i.test(extraError.message || "")) {
          // Falta ejecutar scripts/65-limpieza-plan.sql: se guarda el extra sin el plan para no bloquear
          logger.warn("[Extras] Sin columnas de plan de limpieza; ejecutar scripts/65-limpieza-plan.sql")
          ;({ data: extraInsertado, error: extraError } = await supabase.from("extras_pedido").insert(filaExtra).select().single())
        }

        if (extraError) {
          registrarErrorServidor("[Pedidos] Error insertando extra:", extraError)
          throw extraError
        }

        logger.log("[Pedidos] Extra insertado:", extraInsertado?.nombre, "con subtotal:", extraInsertado?.subtotal)
      }

      // Recalcular totales incluyendo extras
      logger.log("[Pedidos] Llamando a recalcularTotalesPedidoPublic...")
      await recalcularTotalesPedidoPublic(pedido.id)
      
      logger.log("[Pedidos] Totales recalculados con extras")
    } else {
      logger.log("[Pedidos] No hay extras para procesar")
    }
    
    // Crear automáticamente los albaranes de entrega y recogida
    if (shouldUseSupabase()) {
      const extraLimpieza = (extras || []).find((e: any) => e.limpieza_frecuencia)
      const planLimpieza = extraLimpieza
        ? { frecuencia: String(extraLimpieza.limpieza_frecuencia), fechas: (extraLimpieza.limpieza_fechas || []) as string[], cantidad: Number(extraLimpieza.cantidad) || 0 }
        : undefined
      await crearAlbaranesPedido(pedido.id, pedido, planLimpieza)
    }
    
    revalidatePath("/pedidos")
    revalidatePath("/reservas")
    revalidatePath("/facturacion")
    return { success: true, data: pedido }
  } catch (error) {
    registrarErrorServidor("[v0] Error creando pedido:", error)
    return { success: false, error: "Error al crear pedido" }
  }
}

export async function updatePedido(id: string, datos: {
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
  items?: Array<{
    id: string
    cantidad: number
  }>
}) {
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const updated = mockStore.updateReserva(id, datos as any)
    revalidatePath("/pedidos")
    return { success: true, data: updated }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    // Separar items del resto de datos
    const { items, ...datosPedido } = datos

    // Actualizar datos del pedido
    const { data, error } = await adminClient
      .from("pedidos")
      .update({ ...datosPedido, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    // Actualizar cantidades de items si se proporcionaron
    if (items && items.length > 0) {
      for (const item of items) {
        // Obtener precio unitario del item
        const { data: itemData } = await adminClient
          .from("items_pedido")
          .select("precio_unitario")
          .eq("id", item.id)
          .single()

        const precio_unitario = itemData?.precio_unitario || 0

        await adminClient
          .from("items_pedido")
          .update({ 
            cantidad: item.cantidad,
            subtotal: item.cantidad * precio_unitario
          })
          .eq("id", item.id)
      }
    }

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${id}`)
    return { success: true, data }
  } catch (error) {
    registrarErrorServidor("[Pedidos] Error actualizando pedido:", error)
    return { success: false, error: "Error al actualizar pedido" }
  }
}

export async function deletePedido(id: string) {
  const __auth = await exigirModulo("pedidos", "eliminar")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
    registrarErrorServidor("[v0] Error eliminando pedido:", error)
    return { success: false, error: "Error al eliminar pedido" }
  }
}

export async function getPedidoById(id: string) {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
      registrarErrorServidor("[v0] Error obteniendo pedido de Supabase, buscando en mock:", error)
      const reserva = mockStore.getReservas().find((r) => r.id === id)
      return { success: true, data: reserva || null }
    }

    if (!pedido) {
      logger.log("[v0] No se encontró el pedido con id:", id)
      return { success: true, data: null }
    }

    logger.log("[v0] Pedido encontrado, obteniendo items y albaranes...")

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

    logger.log("[v0] Items obtenidos:", { count: items?.length || 0, error: itemsError })

    if (itemsError) {
      registrarErrorServidor("[v0] Error obteniendo items del pedido:", itemsError)
    }

    // Obtener albaranes del pedido
    const { data: albaranes, error: albaranesError } = await supabase
      .from("albaranes")
      .select("id, numero_albaran, tipo, estado, fecha_emision")
      .eq("pedido_id", id)

    logger.log("[v0] Albaranes obtenidos:", { 
      count: albaranes?.length || 0, 
      error: albaranesError,
      albaranes: albaranes 
    })

    if (albaranesError) {
      registrarErrorServidor("[v0] Error obteniendo albaranes:", albaranesError)
    }

    // Obtener extras del pedido
    const { data: extras, error: extrasError } = await supabase
      .from("extras_pedido")
      .select("*")
      .eq("pedido_id", id)

    logger.log("[v0] Extras obtenidos:", { 
      count: extras?.length || 0, 
      error: extrasError 
    })

    if (extrasError) {
      registrarErrorServidor("[v0] Error obteniendo extras:", extrasError)
    }

    // Mapear los items para que coincidan con el formato esperado
    const articulos = (items || []).map((item: any) => ({
      id: item.id,
      articulo_id: item.articulo_id,
      articulo_codigo: item.articulo_codigo,
      articulo_nombre: item.articulo_nombre,
      nombre: item.articulos?.nombre || item.articulo_nombre || "Artículo",
      cantidad: item.cantidad,
      precio_unitario: item.precio_unitario,
      subtotal: item.subtotal,
      tipo_facturacion: item.tipo_facturacion || 'dia',
      unidad_facturacion: item.unidad_facturacion || 'por día',
    }))

    logger.log("[v0] Pedido con artículos:", { pedidoId: id, articulosCount: articulos.length })

    const tieneAlbaranes = (albaranes && albaranes.length > 0)
    logger.log("[v0] Pedido tiene albaranes:", tieneAlbaranes)

    return { 
      success: true, 
      data: { 
        ...pedido, 
        articulos,
        items: articulos, // Alias para compatibilidad
        albaranes: albaranes || [],
        tiene_albaranes: tieneAlbaranes,
        extras: extras || []
      } 
    }
  } catch (error) {
    registrarErrorServidor("[v0] Error obteniendo pedido, buscando en mock:", error)
    const reserva = mockStore.getReservas().find((r) => r.id === id)
    return { success: true, data: reserva || null }
  }
}

export async function convertirReservaAPedido(reservaId: string) {
  const __auth = await exigirModulo("pedidos", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    logger.log("[v0] Usando datos mock para convertir reserva")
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
    registrarErrorServidor("[v0] Error convirtiendo reserva a pedido:", error)
    return { success: false, error: "Error al convertir reserva a pedido" }
  }
}

export async function getItemsPedido(pedidoId: string) {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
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

    logger.log('[getItemsPedido] Items procesados:', itemsConNombre)

    return { success: true, data: itemsConNombre }
  } catch (error) {
    registrarErrorServidor("[Pedidos] Error obteniendo items:", error)
    return { success: false, error: "Error al obtener items del pedido", data: [] }
  }
}

export async function getExtrasPedido(pedidoId: string) {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  if (!shouldUseSupabase()) {
    return { success: true, data: [] }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    const { data, error } = await supabase
      .from('extras_pedido')
      .select(`
        pedido_id,
        nombre,
        descripcion,
        tipo_calculo,
        precio_unitario,
        cantidad,
        subtotal
      `)
      .eq('pedido_id', pedidoId)

    if (error) throw error

    logger.log('[getExtrasPedido] Extras obtenidos:', data?.length || 0)

    return { success: true, data: data || [] }
  } catch (error) {
    registrarErrorServidor("[Pedidos] Error obteniendo extras:", error)
    return { success: false, error: "Error al obtener extras del pedido", data: [] }
  }
}

/**
 * Eliminar un item de un pedido existente
 */
export async function eliminarItemPedido(itemId: string, pedidoId: string) {
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    // Verificar que el pedido tenga más de 1 item
    const { data: items, error: itemsError } = await adminClient
      .from("items_pedido")
      .select("id")
      .eq("pedido_id", pedidoId)

    if (itemsError) throw itemsError

    if (items && items.length <= 1) {
      return { 
        success: false, 
        error: "No se puede eliminar el último artículo del pedido" 
      }
    }

    // Eliminar el item
    const { error } = await adminClient
      .from("items_pedido")
      .delete()
      .eq("id", itemId)

    if (error) throw error

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${pedidoId}`)
    
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[Pedidos] Error eliminando item:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Agregar un item a un pedido existente
 */
export async function agregarItemPedido(pedidoId: string, item: {
  articulo_id: string
  articulo_codigo: string
  articulo_nombre: string
  cantidad: number
  precio_unitario: number
}) {
  const __auth = await exigirModulo("pedidos", "editar")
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
      .from("items_pedido")
      .insert({
        pedido_id: pedidoId,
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

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${pedidoId}`)
    
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[Pedidos] Error agregando item:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Firmar presupuesto de pedido
 */
const UUID_FIRMA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Página pública de firma: solo dice si el presupuesto ya está firmado (sin ningún otro dato). */
export async function estadoFirmaPresupuestoPedido(pedidoId: string): Promise<{ firmado: boolean; existe: boolean; necesitaCodigo: boolean }> {
  if (!UUID_FIRMA.test(String(pedidoId))) return { firmado: false, existe: false, necesitaCodigo: false }
  const adminClient = createAdminClient()
  if (!adminClient) return { firmado: false, existe: false, necesitaCodigo: false }
  const { data } = await adminClient.from("pedidos").select("id, fecha_firma, firma_cliente").eq("id", pedidoId).maybeSingle()
  if (!data) return { firmado: false, existe: false, necesitaCodigo: false }
  const firmado = Boolean((data as any).firma_cliente || (data as any).fecha_firma)
  if (!firmado) await registrarEventoFirma(pedidoId, "enlace_abierto", "cliente (enlace/QR)", null, "presupuesto_pedido")
  // Para ver y firmar hace falta el código enviado al móvil del cliente
  return { firmado, existe: true, necesitaCodigo: !firmado && !(await tieneAccesoCodigo("presupuesto_pedido", pedidoId)) }
}

/** Firma del presupuesto de un pedido: solo administradores (para ver, no se puede editar). */
export async function getFirmaPresupuestoPedido(pedidoId: string) {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, esAdmin: false, error: __auth.error }
  const esAdmin = Boolean(__auth.usuario.roles?.includes("admin"))
  const adminClient = createAdminClient()
  if (!adminClient) return { success: false, esAdmin, error: "Supabase no configurado" }
  const { data } = await adminClient.from("pedidos").select("firma_cliente, fecha_firma").eq("id", pedidoId).maybeSingle()
  const firmado = Boolean((data as any)?.firma_cliente || (data as any)?.fecha_firma)
  return {
    success: true,
    esAdmin,
    firmado,
    fecha_firma: (data as any)?.fecha_firma || null,
    firma_cliente: esAdmin ? (data as any)?.firma_cliente || null : null,
  }
}

export async function firmarPresupuestoPedido(pedidoId: string, firmaJSON: string) {
  if (!shouldUseSupabase()) {
    return { success: false, error: "Supabase no configurado" }
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return { success: false, error: "No se pudo crear cliente admin" }
  }

  try {
    if (!UUID_FIRMA.test(String(pedidoId))) return { success: false, error: "Enlace no válido" }
    // Código del móvil verificado, consentimiento y datos completos
    const valida = await validarFirmaPresupuesto("presupuesto_pedido", pedidoId, firmaJSON)
    if (!valida.ok) return { success: false, error: valida.error, necesitaCodigo: valida.necesitaCodigo }
    const contenidoSha256 = await huellaContenidoPresupuesto("presupuesto_pedido", pedidoId)
    // Un presupuesto solo se puede firmar una vez: si ya tiene firma, no se sustituye
    const { data: firmados, error: updateError } = await adminClient
      .from("pedidos")
      .update({
        firma_cliente: firmaJSON,
        fecha_firma: new Date().toISOString(),
      })
      .eq("id", pedidoId)
      .is("firma_cliente", null)
      .select("id")

    if (updateError) throw updateError
    if (!firmados || firmados.length === 0) {
      return { success: false, yaFirmado: true, error: "Este presupuesto ya está firmado y el enlace ya no está disponible." }
    }
    await registrarFirmaPresupuesto("presupuesto_pedido", pedidoId, valida.datos, contenidoSha256)

    logger.log("[Pedidos] Presupuesto firmado:", pedidoId)
    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${pedidoId}`)
    
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[Pedidos] Error firmando presupuesto:", error)
    return { success: false, error: error.message }
  }
}

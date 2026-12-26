"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { ivaDeCliente } from "@/lib/iva-server"
import { cuotaIva } from "@/lib/iva"

/** La columna no existe todavía (falta ejecutar un script de Supabase). */
const faltaColumna = (e: any) => e?.code === "42703" || e?.code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(String(e?.message || ""))

import { exigirModulo } from "@/lib/auth-helpers"
import { tokenFirmaAlbaran } from "@/lib/session"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { mockStore } from "@/lib/mock-data-store"

export async function crearFacturaParaCliente(clienteId: string) {
  const __auth = await exigirModulo("facturacion", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    // Modo mock: facturar albaranes confirmados del cliente
    const reservas = mockStore.getReservas().filter((r) => r.cliente_id === clienteId && r.estado === "confirmado")
    if (reservas.length === 0) return { success: false, error: "No hay reservas/albaranes para facturar" }

    // En mock, una factura por primera reserva confirmada
    const factura = mockStore.crearFacturaDesdeReserva(reservas[0].id)
    if (!factura) return { success: false, error: "No se pudo crear la factura en mock" }
    revalidatePath("/facturacion")
    return { success: true, data: factura }
  }

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  try {
    // 1) Obtener albaranes del cliente no facturados y entregados/recogidos
    const { data: albaranes, error: albaranesError } = await supabase
      .from("albaranes")
      .select("*, pedido:pedidos (cliente_id, calle, ciudad, codigo_postal)")
      .in(
        "pedido_id",
        (
          await supabase.from("pedidos").select("id").eq("cliente_id", clienteId)
        ).data?.map((p: any) => p.id) || []
      )

    if (albaranesError) throw albaranesError

    // Filtrar no facturados y con estado entregado
    const idsFacturados = (
      await supabase.from("facturas_albaranes").select("albaran_id")
    ).data?.map((x: any) => x.albaran_id)

    const idsFacturadosLegacy = (
      await supabase.from("facturas").select("albaran_id").not("albaran_id", "is", null)
    ).data?.map((x: any) => x.albaran_id)

    const candidatos = (albaranes || []).filter(
      (a: any) =>
        a.estado === "entregado" &&
        !(idsFacturados || []).includes(a.id) &&
        !(idsFacturadosLegacy || []).includes(a.id)
    )

    if (candidatos.length === 0) {
      return { success: false, error: "No hay albaranes entregados sin facturar para este cliente" }
    }

    // 2) Generar número de factura estable
    let numeroFactura = `FAC-${new Date().getFullYear()}-0001`
    try {
      const rpc = await supabase.rpc("generar_numero_factura")
      if (!rpc.error && rpc.data) numeroFactura = rpc.data as string
    } catch {}

    // 3) Insertar factura base
    const fechaEmision = new Date().toISOString().split("T")[0]
    const fechaVenc = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]

    const { data: factura, error: facturaError } = await supabase
      .from("facturas")
      .insert([
        {
          numero_factura: numeroFactura,
          cliente_id: clienteId,
          fecha_emision: fechaEmision,
          fecha_vencimiento: fechaVenc,
          estado: "pendiente",
          subtotal: 0,
          iva: 0,
          total: 0,
        },
      ])
      .select()
      .single()

    if (facturaError) throw facturaError

    // 4) Vincular albaranes a la factura
    const vinculos = candidatos.map((a: any) => ({ factura_id: factura.id, albaran_id: a.id }))
    const { error: linkError } = await supabase.from("facturas_albaranes").insert(vinculos)
    if (linkError) throw linkError

    // 5) Construir líneas desde items_pedido de los pedidos únicos
    const pedidoIds = Array.from(new Set(candidatos.map((a: any) => a.pedido_id)))

    const { data: items, error: itemsError } = await supabase
      .from("items_pedido")
      .select("articulo_nombre, cantidad, precio_unitario, subtotal, pedido_id")
      .in("pedido_id", pedidoIds)

    if (itemsError) throw itemsError

    // Agrupar por articulo_nombre
    const map = new Map<string, { cantidad: number; precio_unitario: number; subtotal: number }>()
    ;(items || []).forEach((it: any) => {
      const key = it.articulo_nombre || "Concepto"
      const prev = map.get(key) || { cantidad: 0, precio_unitario: it.precio_unitario, subtotal: 0 }
      prev.cantidad += it.cantidad
      prev.subtotal += it.subtotal
      prev.precio_unitario = it.precio_unitario
      map.set(key, prev)
    })

    // Insertar líneas
    const lineas = Array.from(map.entries()).map(([descripcion, v]) => ({
      factura_id: factura.id,
      articulo_id: null,
      descripcion,
      cantidad: v.cantidad,
      precio_unitario: v.precio_unitario,
      descuento: 0,
      subtotal: v.subtotal,
    }))

    if (lineas.length > 0) {
      const { error: lineasError } = await supabase.from("lineas_factura").insert(lineas)
      if (lineasError) throw lineasError
    }

    // 6) Calcular totales
    const subtotal = lineas.reduce((s, l) => s + Number(l.subtotal || 0), 0)
    const ivaCli = await ivaDeCliente(clienteId)
    const iva = cuotaIva(subtotal, ivaCli.tipo)
    const total = subtotal + iva

    let { error: updateFacturaError } = await supabase
      .from("facturas")
      .update({ subtotal, iva, total, tipo_iva: ivaCli.tipo, motivo_exencion: ivaCli.motivo })
      .eq("id", factura.id)
    if (updateFacturaError && faltaColumna(updateFacturaError)) {
      // Sin el script 74: se guarda como antes
      ;({ error: updateFacturaError } = await supabase.from("facturas").update({ subtotal, iva, total }).eq("id", factura.id))
    }

    if (updateFacturaError) throw updateFacturaError

    // 7) Marcar albaranes como facturados
    const { error: updAlbError } = await supabase
      .from("albaranes")
      .update({ estado: "facturado" })
      .in("id", candidatos.map((a: any) => a.id))

    if (updAlbError) throw updAlbError

    revalidatePath("/facturacion")
    return { success: true, data: { ...factura, subtotal, iva, total } }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error creando factura:", error)
    return { success: false, error: error.message || "Error al crear factura" }
  }
}

export async function getFacturas() {
  const __auth = await exigirModulo("facturacion", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  logger.log("[getFacturas] Iniciando carga de facturas - VERSION NUEVA SIN CONFLICTOS")
  
  if (!shouldUseSupabase()) {
    return { success: true, data: mockStore.getFacturas() }
  }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  
  try {
    // IMPORTANTE: Los conductores con solo_asignados NO deben ver facturas
    // Solo ven albaranes asignados a ellos
    const { getUsuarioActual } = await import("@/lib/auth-helpers")
    const usuario = await getUsuarioActual()
    
    if (usuario?.permisos?.facturacion?.solo_asignados) {
      logger.log("[getFacturas] Usuario con solo_asignados - devolviendo array vacío")
      return { success: true, data: [] }
    }
    
    // Obtener facturas sin JOIN complejo (evita error de FK)
    const { data: facturas, error } = await supabase
      .from("facturas")
      .select("*")
      .order("created_at", { ascending: false })

    if (error) {
      registrarErrorServidor("[getFacturas] Error obteniendo facturas:", error)
      throw error
    }
    
    logger.log("[getFacturas] Facturas obtenidas:", facturas?.length || 0)
    
    // Obtener clientes únicos
    const clienteIds = [...new Set(facturas?.map(f => f.cliente_id).filter(Boolean))]
    logger.log("[getFacturas] IDs de clientes únicos:", clienteIds.length)
    
    let clientesMap = new Map()
    if (clienteIds.length > 0) {
      const { data: clientes } = await supabase
        .from("clientes")
        .select("id, nombre, apellidos, empresa, email, nif")
        .in("id", clienteIds)
      
      logger.log("[getFacturas] Clientes obtenidos:", clientes?.length || 0)
      clientes?.forEach(c => clientesMap.set(c.id, c))
    }
    
    // Combinar facturas con clientes
    const facturasConCliente = (facturas || []).map(f => ({
      ...f,
      cliente: clientesMap.get(f.cliente_id) || null
    }))
    
    logger.log("[getFacturas] ÉXITO - Facturas con clientes:", facturasConCliente.length)
    return { success: true, data: facturasConCliente }
  } catch (error: any) {
    registrarErrorServidor("[getFacturas] ERROR FATAL:", error)
    return { success: false, error: error.message, data: [] }
  }
}

export async function getFacturaDetalle(facturaId: string) {
  const __auth = await exigirModulo("facturacion", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const f = mockStore.getFacturas().find((x) => x.id === facturaId)
    return { success: true, data: f || null }
  }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  try {
    const { data: factura, error } = await supabase.from("facturas").select("*").eq("id", facturaId).single()
    if (error) throw error

    const { data: links } = await supabase
      .from("facturas_albaranes")
      .select("albaran_id")
      .eq("factura_id", facturaId)

    const albaranIds = (links || []).map((l: any) => l.albaran_id)

    const { data: albaranes } = await supabase
      .from("albaranes")
      .select("*, pedidos:pedido_id (numero_pedido, cliente_id, fecha_emision, fecha_entrega, fecha_fin)")
      .in("id", albaranIds)

    const { data: lineas } = await supabase.from("lineas_factura").select("*").eq("factura_id", facturaId)

    return { success: true, data: { factura, albaranes, lineas } }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getAlbaranDetalle(albaranId: string) {
  const __auth = await exigirModulo("facturacion", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  logger.log("[Albaranes] ===== getAlbaranDetalle() LLAMADO =====", { albaranId })
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  try {
    const { data: albaran, error: albaranError } = await supabase
      .from("albaranes")
      .select("*, pedido:pedidos (*)")
      .eq("id", albaranId)
      .single()
    if (albaranError) throw albaranError
    
    logger.log("[Albaranes] Albarán obtenido:", {
      id: albaran.id,
      numero_albaran: albaran.numero_albaran,
      pedido_id: albaran.pedido_id,
      tiene_pedido: !!albaran.pedido
    })

    const { data: items, error: itemsError } = await supabase
      .from("items_pedido")
      .select("articulo_nombre, cantidad, precio_unitario, subtotal")
      .eq("pedido_id", albaran.pedido_id)
    
    logger.log("[Albaranes] Items consultados:", {
      pedido_id: albaran.pedido_id,
      items_count: items?.length || 0,
      items: items,
      error: itemsError
    })

    let cliente: any = null
    if (albaran?.pedido?.cliente_id) {
      const { data: c } = await supabase
        .from("clientes")
        .select("id, nombre, apellidos, email, telefono, empresa, nif, calle, ciudad, codigo_postal")
        .eq("id", albaran.pedido.cliente_id)
        .single()
      cliente = c
      logger.log("[Albaranes] Cliente obtenido:", cliente?.nombre || "No encontrado")
    }

    const resultado = { ...albaran, items, cliente, token_firma: await tokenFirmaAlbaran(albaran.id) }
    logger.log("[Albaranes] Devolviendo detalle completo:", {
      tiene_items: !!items && items.length > 0,
      num_items: items?.length || 0
    })

    return { success: true, data: resultado }
  } catch (error: any) {
    registrarErrorServidor("[Albaranes] Error en getAlbaranDetalle:", error)
    return { success: false, error: error.message }
  }
}

export async function crearFacturaDesdeAlbaranes(datos: {
  numeroFactura: string
  clienteId: string
  albaranesIds: string[]
  fechaEmision: string
  fechaVencimiento: string
  metodoPago: string
  notas: string
  lineas: Array<{
    descripcion: string
    cantidad: number
    precioUnitario: number
    descuento: number
  }>
}) {
  const __auth = await exigirModulo("facturacion", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: false, error: "Modo mock no soportado para esta operación" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log('[crearFacturaDesdeAlbaranes] Datos recibidos:', datos)

    // Calcular totales
    const subtotal = datos.lineas.reduce((sum, linea) => {
      const lineaSubtotal = linea.cantidad * linea.precioUnitario
      return sum + (lineaSubtotal - (lineaSubtotal * linea.descuento) / 100)
    }, 0)
    
    const ivaCli = await ivaDeCliente(datos.clienteId)
    const iva = cuotaIva(subtotal, ivaCli.tipo)
    const total = subtotal + iva

    // 1. Crear la factura
    const filaFactura: any = {
        numero_factura: datos.numeroFactura,
        cliente_id: datos.clienteId,
        fecha_emision: datos.fechaEmision,
        fecha_vencimiento: datos.fechaVencimiento,
        metodo_pago: datos.metodoPago,
        notas: datos.notas,
        subtotal,
        iva,
        total,
        estado: 'pendiente',
    }
    let { data: factura, error: facturaError } = await supabase
      .from('facturas')
      .insert({ ...filaFactura, tipo_iva: ivaCli.tipo, motivo_exencion: ivaCli.motivo })
      .select()
      .single()
    if (facturaError && faltaColumna(facturaError)) {
      // Sin el script 74: se guarda como antes
      ;({ data: factura, error: facturaError } = await supabase.from('facturas').insert(filaFactura).select().single())
    }

    if (facturaError) {
      registrarErrorServidor('[crearFacturaDesdeAlbaranes] Error creando factura:', facturaError)
      throw facturaError
    }

    logger.log('[crearFacturaDesdeAlbaranes] Factura creada:', factura)

    // 2. Crear las líneas de la factura
    const lineasParaInsertar = datos.lineas.map((linea) => ({
      factura_id: factura.id,
      descripcion: linea.descripcion,
      cantidad: linea.cantidad,
      precio_unitario: linea.precioUnitario,
      subtotal: linea.cantidad * linea.precioUnitario * (1 - linea.descuento / 100),
    }))

    const { error: lineasError } = await supabase
      .from('lineas_factura')
      .insert(lineasParaInsertar)

    if (lineasError) {
      registrarErrorServidor('[crearFacturaDesdeAlbaranes] Error creando líneas:', lineasError)
      throw lineasError
    }

    logger.log('[crearFacturaDesdeAlbaranes] Líneas creadas:', lineasParaInsertar.length)

    // 3. Vincular albaranes con la factura en la tabla facturas_albaranes
    const vinculosAlbaranes = datos.albaranesIds.map((albaranId) => ({
      factura_id: factura.id,
      albaran_id: albaranId,
    }))

    const { error: vinculosError } = await supabase
      .from('facturas_albaranes')
      .insert(vinculosAlbaranes)

    if (vinculosError) {
      registrarErrorServidor('[crearFacturaDesdeAlbaranes] Error vinculando albaranes:', vinculosError)
      // No es crítico, continuamos
    } else {
      logger.log('[crearFacturaDesdeAlbaranes] Albaranes vinculados:', datos.albaranesIds.length)
    }

    // 4. Actualizar estado de los albaranes a 'facturado'
    const { error: albaranesError } = await supabase
      .from('albaranes')
      .update({ estado: 'facturado' })
      .in('id', datos.albaranesIds)

    if (albaranesError) {
      registrarErrorServidor('[crearFacturaDesdeAlbaranes] Error actualizando estado albaranes:', albaranesError)
      // No es crítico, continuamos
    } else {
      logger.log('[crearFacturaDesdeAlbaranes] Albaranes marcados como facturados')
    }

    // Revalidar todas las rutas relevantes
    revalidatePath('/facturacion')
    revalidatePath('/facturacion/albaranes')
    revalidatePath('/facturacion/nueva-factura')
    
    return { 
      success: true, 
      data: factura,
      message: `Factura ${factura.numero_factura} creada exitosamente`
    }
  } catch (error: any) {
    registrarErrorServidor('[crearFacturaDesdeAlbaranes] Error:', error)
    return { 
      success: false, 
      error: error.message || 'Error al crear la factura' 
    }
  }
}

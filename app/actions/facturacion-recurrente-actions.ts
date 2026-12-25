"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { asegurarModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { ejecutarProcesoFacturasRecurrentes } from "@/lib/facturacion-recurrente-proceso"

// ============================================
// FACTURACIÓN RECURRENTE
// ============================================

export interface FacturacionRecurrente {
  id: string
  pedido_id: string
  activa: boolean
  frecuencia: 'mensual' | 'quincenal' | 'semanal'
  dia_facturacion: number
  fecha_inicio: string
  fecha_fin: string
  fecha_proxima_factura: string | null
  fecha_ultima_factura: string | null
  cantidad_facturas_generadas: number
  notas?: string
}

export interface FacturaRecurrente {
  id: string
  facturacion_recurrente_id: string
  factura_id?: string
  pedido_id: string
  periodo_inicio: string
  periodo_fin: string
  estado: 'pendiente' | 'generada' | 'error'
  fecha_generacion?: string
  subtotal: number
  iva: number
  total: number
  error_mensaje?: string
}

/**
 * Verificar si un pedido requiere facturación recurrente
 */
export async function verificarRequiereFacturacionRecurrente(pedidoId: string) {
  await asegurarModulo(["pedidos", "facturacion"], "ver")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, requiere: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase.rpc(
      'pedido_requiere_facturacion_recurrente',
      { pedido_uuid: pedidoId }
    )

    if (error) throw error

    return { success: true, requiere: data === true }
  } catch (error: any) {
    registrarErrorServidor("[verificarRequiereFacturacionRecurrente] Error:", error)
    return { success: false, requiere: false, error: error.message }
  }
}

/**
 * Obtener configuración de facturación recurrente de un pedido
 */
export async function getFacturacionRecurrentePedido(pedidoId: string) {
  await asegurarModulo(["pedidos", "facturacion"], "ver")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: null, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("facturacion_recurrente")
      .select("*")
      .eq("pedido_id", pedidoId)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        // No existe registro
        return { success: true, data: null }
      }
      throw error
    }

    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[getFacturacionRecurrentePedido] Error:", error)
    return { success: false, data: null, error: error.message }
  }
}

/**
 * Activar facturación recurrente para un pedido
 */
export async function activarFacturacionRecurrente(datos: {
  pedido_id: string
  frecuencia?: 'mensual' | 'quincenal' | 'semanal'
  dia_facturacion?: number
  notas?: string
}) {
  await asegurarModulo(["pedidos", "facturacion"], "editar")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Verificar primero si el pedido requiere facturación recurrente
    const verificacion = await verificarRequiereFacturacionRecurrente(datos.pedido_id)
    if (!verificacion.requiere) {
      return { 
        success: false, 
        error: "El pedido no requiere facturación recurrente (debe ser de más de 30 días)" 
      }
    }

    // Llamar a la función SQL para activar
    const { data, error } = await supabase.rpc(
      'activar_facturacion_recurrente',
      {
        pedido_uuid: datos.pedido_id,
        frecuencia_param: datos.frecuencia || 'mensual',
        dia_facturacion_param: datos.dia_facturacion || 1
      }
    )

    if (error) throw error

    // Si hay notas, actualizarlas
    if (datos.notas) {
      await supabase
        .from("facturacion_recurrente")
        .update({ notas: datos.notas })
        .eq("id", data)
    }

    revalidatePath("/pedidos")
    revalidatePath(`/pedidos/${datos.pedido_id}`)
    revalidatePath("/facturacion")
    
    return { success: true, data: { id: data } }
  } catch (error: any) {
    registrarErrorServidor("[activarFacturacionRecurrente] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Desactivar facturación recurrente
 */
export async function desactivarFacturacionRecurrente(id: string) {
  await asegurarModulo(["pedidos", "facturacion"], "editar")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("facturacion_recurrente")
      .update({ activa: false, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    revalidatePath("/pedidos")
    revalidatePath("/facturacion")
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[desactivarFacturacionRecurrente] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Generar factura de un periodo específico
 */
export async function generarFacturaPeriodo(facturacionRecurrenteId: string) {
  await asegurarModulo(["pedidos", "facturacion"], "editar")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase.rpc(
      'generar_factura_periodo',
      { p_facturacion_recurrente_id: facturacionRecurrenteId }
    )

    if (error) throw error

    revalidatePath("/pedidos")
    revalidatePath("/facturacion")
    return { success: true, data: { factura_recurrente_id: data } }
  } catch (error: any) {
    registrarErrorServidor("[generarFacturaPeriodo] Error:", error)
    return { success: false, error: error.message }
  }
}

/**
 * Obtener facturas generadas de una configuración recurrente
 */
export async function getFacturasRecurrentes(facturacionRecurrenteId: string) {
  await asegurarModulo(["pedidos", "facturacion"], "ver")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("facturas_recurrentes")
      .select("*")
      .eq("facturacion_recurrente_id", facturacionRecurrenteId)
      .order("periodo_inicio", { ascending: false })

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[getFacturasRecurrentes] Error:", error)
    return { success: false, data: [], error: error.message }
  }
}

/**
 * Procesar todas las facturas recurrentes pendientes (solo usuarios con permiso; el cron usa la versión interna)
 */
export async function procesarFacturasRecurrentesPendientes() {
  await asegurarModulo(["pedidos", "facturacion"], "editar")
  return ejecutarProcesoFacturasRecurrentes()
}

/**
 * Obtener todas las configuraciones de facturación recurrente activas
 */
export async function getFacturacionesRecurrentesActivas() {
  await asegurarModulo(["pedidos", "facturacion"], "ver")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("facturacion_recurrente")
      .select(`
        *,
        pedido:pedidos (
          numero_pedido,
          cliente_nombre,
          estado
        )
      `)
      .eq("activa", true)
      .order("fecha_proxima_factura")

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[getFacturacionesRecurrentesActivas] Error:", error)
    return { success: false, data: [], error: error.message }
  }
}

/**
 * Actualizar configuración de facturación recurrente
 */
export async function updateFacturacionRecurrente(
  id: string,
  datos: {
    frecuencia?: 'mensual' | 'quincenal' | 'semanal'
    dia_facturacion?: number
    notas?: string
  }
) {
  await asegurarModulo(["pedidos", "facturacion"], "editar")

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("facturacion_recurrente")
      .update({
        ...datos,
        updated_at: new Date().toISOString()
      })
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    revalidatePath("/pedidos")
    revalidatePath("/facturacion")
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[updateFacturacionRecurrente] Error:", error)
    return { success: false, error: error.message }
  }
}

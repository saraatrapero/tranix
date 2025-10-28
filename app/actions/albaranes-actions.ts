"use server"

import { createAdminClient } from "@/lib/supabase/server"

export interface Albaran {
  id: string
  numero_albaran: string
  pedido_id: string
  fecha_emision: string
  fecha_entrega: string | null
  estado: string
  observaciones: string | null
  firma_cliente: string | null
  cliente: {
    id: string
    nombre: string
    email: string
  }
}

export async function getAlbaranes(): Promise<any[]> {
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  const { data: albaranesData, error: albaranesError } = await supabase
    .from("albaranes")
    .select("*")
    .order("fecha_emision", { ascending: false })

  if (albaranesError) {
    console.error("[v0] Error al obtener albaranes:", albaranesError)
    return []
  }

  if (!albaranesData || albaranesData.length === 0) {
    return []
  }

  const pedidoIds = albaranesData.map((a: any) => a.pedido_id).filter(Boolean)

  if (pedidoIds.length === 0) {
    return albaranesData.map((albaran: any) => ({
      ...albaran,
      cliente: {
        id: "",
        nombre: "Sin cliente",
        email: "",
      },
    }))
  }

  const { data: pedidosData, error: pedidosError } = await supabase
    .from("pedidos")
    .select("id, cliente_id")
    .in("id", pedidoIds)

  if (pedidosError) {
    console.error("[v0] Error al obtener pedidos:", pedidosError)
  }

  const clienteIds = (pedidosData || []).map((p: any) => p.cliente_id).filter(Boolean)

  let clientesData: any[] = []
  if (clienteIds.length > 0) {
    const { data, error: clientesError } = await supabase
      .from("usuarios")
      .select("id, nombre, email")
      .in("id", clienteIds)

    if (clientesError) {
      console.error("[v0] Error al obtener clientes:", clientesError)
    } else {
      clientesData = data || []
    }
  }

  const albaranes = albaranesData.map((albaran: any) => {
    const pedido = pedidosData?.find((p: any) => p.id === albaran.pedido_id)
    const cliente = clientesData.find((c: any) => c.id === pedido?.cliente_id)

    return {
      ...albaran,
      cliente: {
        id: cliente?.id || "",
        nombre: cliente?.nombre || "Cliente desconocido",
        email: cliente?.email || "",
      },
    }
  })

  return albaranes
}

export async function updateAlbaranFirma(
  albaranId: string,
  firmaData: {
    nombre: string
    dni: string
    firma: string
  },
): Promise<void> {
  const supabase = createAdminClient()
  if (!supabase) {
    throw new Error("Supabase no configurado")
  }

  const { error } = await supabase
    .from("albaranes")
    .update({
      firma_cliente: JSON.stringify(firmaData),
      estado: "entregado",
      fecha_entrega: new Date().toISOString().split("T")[0],
    })
    .eq("id", albaranId)

  if (error) {
    console.error("[v0] Error al actualizar firma:", error)
    throw new Error(`Error al actualizar firma: ${error.message}`)
  }
}

export async function createAlbaran(formData: {
  numero_albaran: string
  pedido_id: string
  fecha_emision: string
  fecha_entrega: string
  direccion_entrega: string
  responsable_entrega: string
  observaciones?: string
  estado?: string
}) {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    console.log("[v0] Creando albarán:", formData)

    if (!formData.pedido_id || formData.pedido_id.length < 36) {
      return { success: false, error: "ID de pedido inválido" }
    }

    const { data, error } = await supabase
      .from("albaranes")
      .insert([
        {
          ...formData,
          estado: formData.estado || "pendiente",
        },
      ])
      .select()
      .single()

    if (error) {
      console.error("[v0] Error creando albarán:", error.message)
      throw error
    }

    console.log("[v0] Albarán creado exitosamente:", data)
    return { success: true, data }
  } catch (error: any) {
    console.error("[v0] Error creando albarán:", error.message || error)
    return { success: false, error: error.message || "Error al crear albarán" }
  }
}

export async function getAlbaranesByResponsable(responsable: string): Promise<any[]> {
  const supabase = createAdminClient()
  if (!supabase) {
    return []
  }

  const { data: albaranesData, error: albaranesError } = await supabase
    .from("albaranes")
    .select("*")
    .eq("responsable_entrega", responsable)
    .order("fecha_emision", { ascending: false })

  if (albaranesError) {
    console.error("[v0] Error al obtener albaranes por responsable:", albaranesError)
    return []
  }

  if (!albaranesData || albaranesData.length === 0) {
    return []
  }

  const pedidoIds = albaranesData.map((a: any) => a.pedido_id).filter(Boolean)

  if (pedidoIds.length === 0) {
    return albaranesData.map((albaran: any) => ({
      ...albaran,
      cliente: {
        id: "",
        nombre: "Sin cliente",
        email: "",
      },
    }))
  }

  const { data: pedidosData, error: pedidosError } = await supabase
    .from("pedidos")
    .select("id, cliente_id")
    .in("id", pedidoIds)

  if (pedidosError) {
    console.error("[v0] Error al obtener pedidos:", pedidosError)
  }

  const clienteIds = (pedidosData || []).map((p: any) => p.cliente_id).filter(Boolean)

  let clientesData: any[] = []
  if (clienteIds.length > 0) {
    const { data, error: clientesError } = await supabase
      .from("usuarios")
      .select("id, nombre, email")
      .in("id", clienteIds)

    if (clientesError) {
      console.error("[v0] Error al obtener clientes:", clientesError)
    } else {
      clientesData = data || []
    }
  }

  const albaranes = albaranesData.map((albaran: any) => {
    const pedido = pedidosData?.find((p: any) => p.id === albaran.pedido_id)
    const cliente = clientesData.find((c: any) => c.id === pedido?.cliente_id)

    return {
      ...albaran,
      cliente: {
        id: cliente?.id || "",
        nombre: cliente?.nombre || "Cliente desconocido",
        email: cliente?.email || "",
      },
    }
  })

  return albaranes
}

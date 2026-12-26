"use server"

import { normalizarTipoIva } from "@/lib/iva"
const faltaColumnaIva = (e: any) => e?.code === "42703" || e?.code === "PGRST204" || /tipo_iva|motivo_exencion/i.test(String(e?.message || ""))

import { shouldUseSupabase, createAdminClient } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { mockStore } from "@/lib/mock-data-store"
import { revalidatePath } from "next/cache"
import { logger } from "@/lib/logger"

export async function getClientes(filters?: { search?: string; tipo?: string }) {
  const __auth = await exigirModulo(["clientes", "reservas", "pedidos", "facturacion", "informes", "inventario", "contabilidad", "dashboard"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  if (!shouldUseSupabase()) {
    logger.log("[v0] Usando datos mock para clientes")
    let clientes = mockStore.getClientes()

    if (filters?.search) {
      const searchLower = filters.search.toLowerCase()
      clientes = clientes.filter(
        (c) =>
          c.nombre.toLowerCase().includes(searchLower) ||
          c.email.toLowerCase().includes(searchLower) ||
          c.empresa?.toLowerCase().includes(searchLower),
      )
    }

    return { success: true, data: clientes }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    let query = supabase.from("clientes").select("*").order("created_at", { ascending: false })

    if (filters?.search) {
      query = query.or(
        `nombre.ilike.%${filters.search}%,email.ilike.%${filters.search}%,empresa.ilike.%${filters.search}%`,
      )
    }

    const { data, error } = await query

    if (error) throw error

    logger.log("[v0] Clientes obtenidos:", data?.length || 0)
    
    // Mapear observaciones → notas para todos los clientes
    const clientesConNotas = data?.map(cliente => ({
      ...cliente,
      notas: cliente.observaciones || ""
    })) || []
    
    return { success: true, data: clientesConNotas }
  } catch (error) {
    logger.error("[v0] Error obteniendo clientes:", error)
    return { success: false, data: [], error: "Error al obtener clientes" }
  }
}

export async function createCliente(formData: {
  provincia?: string
  notas?: string
  nombre: string
  apellidos?: string
  email: string
  telefono: string
  calle?: string
  codigo_postal?: string
  ciudad?: string
  pais?: string
  empresa?: string
  nif?: string
  tipo_iva?: number
  motivo_exencion?: string
}) {
  const __auth = await exigirModulo("clientes", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const newCliente = mockStore.addCliente({
      nombre: formData.nombre,
      email: formData.email,
      telefono: formData.telefono,
      empresa: formData.empresa,
      direccion: `${formData.calle}, ${formData.codigo_postal} ${formData.ciudad}`,
    })
    revalidatePath("/clientes")
    return { success: true, data: newCliente }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[v0] Creating cliente with data:", formData)

    // Mapear al esquema real de "usuarios" (usa "apellidos" plural y "nif")
    // Mapear notas → observaciones
    const insertData = {
      nombre: formData.nombre,
      apellidos: formData.apellidos || "",
      email: formData.email,
      telefono: formData.telefono,
      empresa: formData.empresa || null,
      nif: formData.nif || null,
      calle: formData.calle || null,
      ciudad: formData.ciudad || null,
      codigo_postal: formData.codigo_postal || null,
      pais: formData.pais || "España",
      observaciones: (formData as any).notas || null,
    }
    const tipoIva = normalizarTipoIva(formData.tipo_iva)
    const datosIva = { tipo_iva: tipoIva, motivo_exencion: tipoIva === 0 ? formData.motivo_exencion || null : null }

    let { data, error } = await supabase.from("clientes").insert([{ ...insertData, ...datosIva }]).select().single()
    if (error && faltaColumnaIva(error)) {
      // Sin el script 74 todavía: se guarda sin IVA propio (21 %)
      ;({ data, error } = await supabase.from("clientes").insert([insertData]).select().single())
    }

    if (error) {
      logger.error("[v0] Error from Supabase:", error)
      throw error
    }

    logger.log("[v0] Cliente created successfully:", data)
    revalidatePath("/clientes")
    
    // Mapear observaciones → notas para el frontend
    const dataConNotas = data ? { ...data, notas: data.observaciones || "" } : data
    return { success: true, data: dataConNotas }
  } catch (error) {
    logger.error("[v0] Error creando cliente:", error)
    return { success: false, error: "Error al crear cliente" }
  }
}

export async function updateCliente(id: string, formData: any) {
  const __auth = await exigirModulo("clientes", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: true, data: null }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Mapear campos del frontend a la base de datos
    const datosParaDB: any = {}
    
    // Campos que SÍ existen en la tabla clientes
    const camposPermitidos = [
      'nombre', 'apellidos', 'email', 'telefono', 'empresa', 'nif', 'tipo_iva', 'motivo_exencion',
      'calle', 'numero', 'codigo_postal', 'ciudad', 'provincia', 'pais'
    ]
    
    // Copiar solo campos permitidos
    for (const campo of camposPermitidos) {
      if (campo in formData) {
        datosParaDB[campo] = formData[campo]
      }
    }
    
    // Mapear notas → observaciones
    if ('notas' in formData) {
      datosParaDB.observaciones = formData.notas
    }
    
    logger.log("[v0] updateCliente - Datos a guardar:", datosParaDB)
    
    if ("tipo_iva" in datosParaDB) {
      datosParaDB.tipo_iva = normalizarTipoIva(datosParaDB.tipo_iva)
      if (datosParaDB.tipo_iva !== 0) datosParaDB.motivo_exencion = null
    }
    let { data, error } = await supabase.from("clientes").update(datosParaDB).eq("id", id).select().single()
    if (error && faltaColumnaIva(error)) {
      // Sin el script 74 todavía: se guarda el resto de datos
      const { tipo_iva, motivo_exencion, ...resto } = datosParaDB
      ;({ data, error } = await supabase.from("clientes").update(resto).eq("id", id).select().single())
    }

    if (error) throw error

    revalidatePath("/clientes")
    
    // Mapear de vuelta observaciones → notas para el frontend
    const dataConNotas = data ? { ...data, notas: data.observaciones || "" } : data
    return { success: true, data: dataConNotas }
  } catch (error) {
    logger.error("[v0] Error actualizando cliente:", error)
    return { success: false, error: "Error al actualizar cliente" }
  }
}

export async function deleteCliente(id: string) {
  const __auth = await exigirModulo("clientes", "eliminar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: true }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[deleteCliente] Intentando eliminar cliente:", id)
    
    const { error } = await supabase.from("clientes").delete().eq("id", id)

    if (error) {
      logger.error("[deleteCliente] Error de Supabase:", error)
      
      // Detectar si es un error de foreign key
      if (error.code === '23503') {
        return { 
          success: false, 
          error: "No se puede eliminar el cliente porque tiene pedidos, reservas o facturas asociadas. Primero ejecuta el script SQL 26-fix-clientes-delete-cascade.sql en Supabase." 
        }
      }
      
      throw error
    }

    logger.log("[deleteCliente] Cliente eliminado exitosamente:", id)
    revalidatePath("/clientes")
    revalidatePath(`/clientes/${id}`)
    return { success: true }
  } catch (error: any) {
    logger.error("[deleteCliente] Error eliminando cliente:", error)
    return { success: false, error: error.message || "Error al eliminar cliente" }
  }
}

export async function getClienteById(id: string) {
  const __auth = await exigirModulo(["clientes", "reservas", "pedidos", "facturacion", "informes", "inventario", "contabilidad", "dashboard"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  logger.log("[v0] getClienteById - INICIO - ID:", id, "- Usar Supabase:", shouldUseSupabase())
  
  if (!shouldUseSupabase()) {
    logger.log("[v0] getClienteById - Usando MOCK DATA")
    // Mock data para desarrollo
    const mockClientes = [
      {
        id: "1",
        nombre: "Juan Pérez",
        email: "juan@example.com",
        telefono: "600123456",
        empresa: "Eventos S.L.",
        nif: "12345678A",
        calle: "Calle Mayor 123",
        codigo_postal: "28001",
        ciudad: "Madrid",
        provincia: "Madrid",
        tipo_cliente: "empresa",
        notas: "Cliente preferente",
      },
      {
        id: "2",
        nombre: "María García",
        email: "maria@example.com",
        telefono: "600987654",
        empresa: null,
        nif: "87654321B",
        calle: "Avenida Principal 45",
        codigo_postal: "28002",
        ciudad: "Madrid",
        provincia: "Madrid",
        tipo_cliente: "particular",
        notas: "",
      },
    ]
    const cliente = mockClientes.find((c) => c.id === id)
    if (cliente) {
      return { success: true, data: cliente }
    }
    return { success: false, error: "Cliente no encontrado" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[v0] getClienteById - Buscando cliente:", id)
    const { data, error } = await supabase.from("clientes").select("*").eq("id", id).maybeSingle()

    if (error) {
      logger.error("[v0] getClienteById - Error de Supabase:", error)
      throw error
    }
    
    if (!data) {
      logger.log("[v0] getClienteById - Cliente no encontrado en Supabase")
      logger.log("[v0] getClienteById - Intentando con datos mock como fallback")
      
      // Fallback a mock data
      const mockClientes = [
        {
          id: "1",
          nombre: "Juan Pérez",
          email: "juan@example.com",
          telefono: "600123456",
          empresa: "Eventos S.L.",
          nif: "12345678A",
          calle: "Calle Mayor 123",
          codigo_postal: "28001",
          ciudad: "Madrid",
          provincia: "Madrid",
          tipo_cliente: "empresa",
          notas: "Cliente preferente",
        },
        {
          id: "2",
          nombre: "María García",
          email: "maria@example.com",
          telefono: "600987654",
          empresa: null,
          nif: "87654321B",
          calle: "Avenida Principal 45",
          codigo_postal: "28002",
          ciudad: "Madrid",
          provincia: "Madrid",
          tipo_cliente: "particular",
          notas: "",
        },
      ]
      const mockCliente = mockClientes.find((c) => c.id === id)
      if (mockCliente) {
        logger.log("[v0] getClienteById - Cliente encontrado en mock data:", mockCliente)
        return { success: true, data: mockCliente }
      }
      
      return { success: false, error: "Cliente no encontrado" }
    }

    logger.log("[v0] getClienteById - Cliente encontrado:", data)
    logger.log("[v0] getClienteById - Campos del cliente:", Object.keys(data))
    logger.log("[v0] getClienteById - Tiene calle?:", !!data.calle, "- Valor:", data.calle)
    logger.log("[v0] getClienteById - Tiene observaciones?:", !!data.observaciones, "- Valor:", data.observaciones)
    
    // Mapear observaciones → notas para compatibilidad con el frontend
    const clienteConNotas = {
      ...data,
      notas: data.observaciones || "",
    }
    
    return { success: true, data: clienteConNotas }
  } catch (error) {
    logger.error("[v0] Error obteniendo cliente:", error)
    return { success: false, error: "Error al obtener cliente" }
  }
}

export async function getClientePedidos(clienteId: string) {
  const __auth = await exigirModulo(["clientes", "reservas", "pedidos", "facturacion", "informes", "inventario", "contabilidad", "dashboard"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  if (!shouldUseSupabase()) {
    return { success: true, data: [] }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase
      .from("pedidos")
      .select("*")
      .eq("cliente_id", clienteId)
      .order("fecha_pedido", { ascending: false })

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error) {
    logger.error("[v0] Error obteniendo pedidos del cliente:", error)
    return { success: false, data: [], error: "Error al obtener pedidos" }
  }
}

// Obtener clientes que tienen pedidos confirmados (para crear albaranes)
export async function getClientesConPedidosConfirmados() {
  const __auth = await exigirModulo(["clientes", "reservas", "pedidos", "facturacion", "informes", "inventario", "contabilidad", "dashboard"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  if (!shouldUseSupabase()) {
    return { success: true, data: mockStore.getClientes() }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, data: [], error: "Supabase no configurado" }
  }

  try {
    // Obtener IDs de clientes que tienen pedidos confirmados
    const { data: pedidos, error: pedidosError } = await supabase
      .from("pedidos")
      .select("cliente_id")
      .eq("estado", "confirmado")

    if (pedidosError) throw pedidosError

    // Obtener IDs únicos
    const clienteIds = [...new Set(pedidos?.map(p => p.cliente_id).filter(Boolean))]

    if (clienteIds.length === 0) {
      return { success: true, data: [] }
    }

    // Obtener datos de esos clientes
    const { data: clientes, error: clientesError } = await supabase
      .from("clientes")
      .select("*")
      .in("id", clienteIds)
      .order("nombre", { ascending: true })

    if (clientesError) throw clientesError

    return { success: true, data: clientes || [] }
  } catch (error) {
    logger.error("[v0] Error obteniendo clientes con pedidos:", error)
    return { success: false, data: [], error: "Error al obtener clientes" }
  }
}

/** IVA del cliente (para mostrar los totales antes de facturar). */
export async function getIvaCliente(clienteId: string): Promise<{ tipo: number; motivo: string | null }> {
  const auth = await exigirModulo(["clientes", "facturacion"], "ver")
  if (!auth.ok) return { tipo: 21, motivo: null }
  const { ivaDeCliente } = await import("@/lib/iva-server")
  return ivaDeCliente(clienteId)
}

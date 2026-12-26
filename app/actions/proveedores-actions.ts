"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { revalidatePath } from "next/cache"

export interface Proveedor {
  id: string
  nombre: string
  contacto?: string
  telefono?: string
  email?: string
  direccion?: string
  cif?: string
  notas?: string
  activo: boolean
}

export async function getProveedores(search?: string) {
  const __auth = await exigirModulo(["proveedores", "articulos", "contabilidad", "inventario"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  if (!shouldUseSupabase()) {
    // Mock data
    const mockProveedores: Proveedor[] = [
      {
        id: "1",
        nombre: "Muebles García S.L.",
        contacto: "Juan García",
        telefono: "912345678",
        email: "info@mueblesgarcia.com",
        activo: true,
      },
      {
        id: "2",
        nombre: "Eventos Pro",
        contacto: "María López",
        telefono: "923456789",
        email: "ventas@eventospro.com",
        activo: true,
      },
      {
        id: "3",
        nombre: "Iluminación Total",
        contacto: "Pedro Martínez",
        telefono: "934567890",
        email: "contacto@iluminaciontotal.com",
        activo: true,
      },
    ]

    if (search) {
      const searchLower = search.toLowerCase()
      return { success: true, data: mockProveedores.filter((p) => p.nombre.toLowerCase().includes(searchLower)) }
    }

    return { success: true, data: mockProveedores }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    let query = supabase.from("proveedores").select("*").eq("activo", true).order("nombre", { ascending: true })

    if (search) {
      query = query.ilike("nombre", `%${search}%`)
    }

    const { data, error } = await query

    if (error) throw error

    logger.log("[v0] Proveedores obtenidos:", data?.length || 0)
    return { success: true, data: data || [] }
  } catch (error) {
    registrarErrorServidor("[v0] Error obteniendo proveedores:", error)
    return { success: false, error: "Error al obtener proveedores", data: [] }
  }
}

export async function createProveedor(formData: {
  nombre: string
  contacto?: string
  telefono?: string
  email?: string
  direccion?: string
  calle?: string
  numero?: string
  codigo_postal?: string
  ciudad?: string
  provincia?: string
  cif?: string
  notas?: string
}) {
  const __auth = await exigirModulo("proveedores", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: true, data: { id: Date.now().toString(), ...formData, activo: true } }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[v0] createProveedor - Datos a insertar:", formData)
    
    const { data, error } = await supabase
      .from("proveedores")
      .insert([{ ...formData, activo: true }])
      .select()
      .single()

    if (error) throw error

    logger.log("[v0] createProveedor - Proveedor creado:", data)
    revalidatePath("/proveedores")
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error creando proveedor:", error)
    if (error.code === "23505") {
      return { success: false, error: "Ya existe un proveedor con ese nombre" }
    }
    return { success: false, error: "Error al crear proveedor" }
  }
}

export async function getProveedorById(id: string) {
  const __auth = await exigirModulo(["proveedores", "articulos", "contabilidad", "inventario"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    const mockProveedores: Proveedor[] = [
      {
        id: "1",
        nombre: "Muebles García S.L.",
        contacto: "Juan García",
        telefono: "912345678",
        email: "info@mueblesgarcia.com",
        activo: true,
      },
      {
        id: "2",
        nombre: "Eventos Pro",
        contacto: "María López",
        telefono: "923456789",
        email: "ventas@eventospro.com",
        activo: true,
      },
    ]
    const proveedor = mockProveedores.find((p) => p.id === id)
    if (proveedor) {
      return { success: true, data: proveedor }
    }
    return { success: false, error: "Proveedor no encontrado" }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[v0] getProveedorById - Buscando proveedor:", id)
    const { data, error } = await supabase
      .from("proveedores")
      .select("*")
      .eq("id", id)
      .maybeSingle()

    if (error) {
      registrarErrorServidor("[v0] getProveedorById - Error de Supabase:", error)
      throw error
    }
    if (!data) {
      logger.log("[v0] getProveedorById - Proveedor no encontrado")
      return { success: false, error: "Proveedor no encontrado" }
    }

    logger.log("[v0] getProveedorById - Proveedor encontrado:", data)
    logger.log("[v0] getProveedorById - Campos del proveedor:", Object.keys(data))
    return { success: true, data }
  } catch (error) {
    registrarErrorServidor("[v0] Error obteniendo proveedor:", error)
    return { success: false, error: "Error al obtener proveedor" }
  }
}

export async function updateProveedor(
  id: string,
  formData: {
    nombre: string
    contacto?: string
    telefono?: string
    email?: string
    direccion?: string
    calle?: string
    numero?: string
    codigo_postal?: string
    ciudad?: string
    provincia?: string
    cif?: string
    notas?: string
    activo?: boolean
  }
) {
  const __auth = await exigirModulo("proveedores", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: true, data: { id, ...formData } }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    logger.log("[v0] updateProveedor - Datos a actualizar:", formData)
    
    const { data, error } = await supabase
      .from("proveedores")
      .update(formData)
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    revalidatePath("/proveedores")
    revalidatePath(`/proveedores/${id}`)
    logger.log("[v0] updateProveedor - Proveedor actualizado:", data)
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error actualizando proveedor:", error)
    if (error.code === "23505") {
      return { success: false, error: "Ya existe un proveedor con ese nombre" }
    }
    return { success: false, error: "Error al actualizar proveedor" }
  }
}

export async function deleteProveedor(id: string) {
  const __auth = await exigirModulo("proveedores", "eliminar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!shouldUseSupabase()) {
    return { success: true }
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { error } = await supabase.from("proveedores").delete().eq("id", id)

    if (error) throw error

    revalidatePath("/proveedores")
    return { success: true }
  } catch (error: any) {
    registrarErrorServidor("[v0] Error eliminando proveedor:", error)
    if (error.code === "23503") {
      return { success: false, error: "No se puede eliminar el proveedor porque tiene artículos asociados" }
    }
    return { success: false, error: "Error al eliminar proveedor" }
  }
}

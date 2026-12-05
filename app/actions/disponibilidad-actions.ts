"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

/**
 * Obtiene la disponibilidad de artículos con entidades físicas
 * para un rango de fechas específico
 */
export async function getDisponibilidadArticulos(params: {
  fechaInicio: string
  fechaFin: string
  categoriaId?: string
  search?: string
}) {
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")
    const { fechaInicio, fechaFin, categoriaId, search } = params

    // 1. Obtener artículos con entidades físicas
    let queryArticulos = supabase
      .from("articulos")
      .select(`
        id,
        nombre,
        codigo,
        precio_por_dia,
        categoria,
        imagen_url,
        entidades_articulos (
          id,
          codigo_unico,
          estado
        )
      `)
      .eq("activo", true)
      .order("nombre")

    if (categoriaId) {
      queryArticulos = queryArticulos.eq("categoria", categoriaId)
    }

    if (search) {
      queryArticulos = queryArticulos.or(`nombre.ilike.%${search}%,codigo.ilike.%${search}%`)
    }

    const { data: articulos, error: articulosError } = await queryArticulos

    if (articulosError) {
      console.error("[getDisponibilidadArticulos] Error obteniendo artículos:", articulosError)
      return { success: false, error: articulosError.message }
    }

    if (!articulos || articulos.length === 0) {
      return { success: true, data: [] }
    }

    // 2. Obtener reservas activas en el rango de fechas
    const { data: reservasActivas, error: reservasError } = await supabase
      .from("items_reserva")
      .select(`
        id,
        cantidad,
        articulo_id,
        reservas (
          id,
          fecha_inicio,
          fecha_fin,
          estado,
          clientes (
            id,
            nombre,
            apellidos
          )
        )
      `)
      .in("reservas.estado", ["confirmada", "pendiente"])
      .gte("reservas.fecha_fin", fechaInicio)
      .lte("reservas.fecha_inicio", fechaFin)

    if (reservasError) {
      console.error("[getDisponibilidadArticulos] Error obteniendo reservas:", reservasError)
    }

    // 3. Calcular disponibilidad por artículo
    const articulosConDisponibilidad = articulos.map((articulo: any) => {
      const entidades = articulo.entidades_articulos || []
      const totalEntidades = entidades.length

      // Obtener reservas del artículo
      const reservasArticulo = (reservasActivas || []).filter(
        (item: any) => item.articulo_id === articulo.id
      )

      // Calcular cantidad total reservada
      const cantidadReservada = reservasArticulo.reduce(
        (sum: number, item: any) => sum + (item.cantidad || 0),
        0
      )

      const disponibles = Math.max(0, totalEntidades - cantidadReservada)

      // Mapear entidades con información de disponibilidad
      const entidadesConEstado = entidades.map((entidad: any, index: number) => {
        // Asignar reservas a las primeras N entidades (simplificado)
        const estaOcupada = index < cantidadReservada
        
        return {
          id: entidad.id,
          codigo: entidad.codigo_unico,
          estado: entidad.estado,
          disponible: !estaOcupada && entidad.estado === "disponible",
          reservas: estaOcupada && reservasArticulo.length > 0 
            ? reservasArticulo.slice(0, 1).map((item: any) => ({
                id: item.reservas?.id || "",
                fechaInicio: item.reservas?.fecha_inicio || "",
                fechaFin: item.reservas?.fecha_fin || "",
                estado: item.reservas?.estado || "",
                cliente: item.reservas?.clientes
                  ? `${item.reservas.clientes.nombre} ${item.reservas.clientes.apellidos || ""}`.trim()
                  : "Cliente desconocido",
              }))
            : [],
        }
      })

      return {
        id: articulo.id,
        nombre: articulo.nombre,
        codigo: articulo.codigo,
        precio: articulo.precio_por_dia || 0,
        categoria: articulo.categoria || "Sin categoría",
        imagen: articulo.imagen_url,
        cantidad: totalEntidades,
        disponibles,
        entidades: entidadesConEstado,
      }
    })

    console.log(
      `[getDisponibilidadArticulos] ${articulosConDisponibilidad.length} artículos con disponibilidad`
    )

    return { success: true, data: articulosConDisponibilidad }
  } catch (error) {
    console.error("[getDisponibilidadArticulos] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
    }
  }
}

/**
 * Obtiene las categorías de artículos para filtros
 */
export async function getCategoriasArticulos() {
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")

    const { data, error } = await supabase
      .from("categorias")
      .select("id, nombre")
      .order("nombre")

    if (error) {
      console.error("[getCategoriasArticulos] Error:", error)
      return { success: false, error: error.message }
    }

    return { success: true, data: data || [] }
  } catch (error) {
    console.error("[getCategoriasArticulos] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
    }
  }
}

/**
 * Crea una nueva reserva rápida desde el módulo de disponibilidad
 */
export async function crearReservaRapida(params: {
  articuloId: string
  entidadId?: string
  clienteId: string
  fechaInicio: string
  fechaFin: string
  horaInicio?: string
  horaFin?: string
  notas?: string
}) {
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")

    // 1. Crear la reserva principal
    const { data: reserva, error: reservaError } = await supabase
      .from("reservas")
      .insert({
        cliente_id: params.clienteId,
        fecha_inicio: params.fechaInicio,
        fecha_fin: params.fechaFin,
        hora_inicio: params.horaInicio || "09:00",
        hora_fin: params.horaFin || "18:00",
        estado: "confirmada",
        notas: params.notas,
        total: 0, // Se calculará después
      })
      .select()
      .single()

    if (reservaError) {
      console.error("[crearReservaRapida] Error creando reserva:", reservaError)
      return { success: false, error: reservaError.message }
    }

    // 2. Obtener precio del artículo
    const { data: articulo, error: articuloError } = await supabase
      .from("articulos")
      .select("precio_alquiler")
      .eq("id", params.articuloId)
      .single()

    if (articuloError) {
      console.error("[crearReservaRapida] Error obteniendo artículo:", articuloError)
      return { success: false, error: articuloError.message }
    }

    // 3. Calcular días de alquiler
    const inicio = new Date(params.fechaInicio)
    const fin = new Date(params.fechaFin)
    const dias = Math.ceil((fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)) + 1

    // 4. Crear item de reserva
    const { error: itemError } = await supabase.from("items_reserva").insert({
      reserva_id: reserva.id,
      articulo_id: params.articuloId,
      entidad_id: params.entidadId || null,
      cantidad: 1,
      precio_unitario: articulo.precio_alquiler || 0,
    })

    if (itemError) {
      console.error("[crearReservaRapida] Error creando item:", itemError)
      // Intentar eliminar la reserva creada
      await supabase.from("reservas").delete().eq("id", reserva.id)
      return { success: false, error: itemError.message }
    }

    // 5. Actualizar total de la reserva
    const total = (articulo.precio_alquiler || 0) * dias
    await supabase.from("reservas").update({ total }).eq("id", reserva.id)

    revalidatePath("/disponibilidad")
    revalidatePath("/reservas")

    console.log("[crearReservaRapida] Reserva creada:", reserva.id)

    return { success: true, data: reserva }
  } catch (error) {
    console.error("[crearReservaRapida] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
    }
  }
}

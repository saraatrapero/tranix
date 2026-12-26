"use server"
import { logger } from "@/lib/logger"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo } from "@/lib/auth-helpers"

import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { PEDIDOS_QUE_NO_OCUPAN, RESERVAS_QUE_NO_OCUPAN, listaFiltro } from "@/lib/ocupacion"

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
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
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
      registrarErrorServidor("[getDisponibilidadArticulos] Error obteniendo artículos:", articulosError)
      return { success: false, error: articulosError.message }
    }

    if (!articulos || articulos.length === 0) {
      return { success: true, data: [] }
    }

    // 2. Ocupación en el rango: reservas y pedidos vivos que se solapan con las fechas
    const ocupaciones: {
      articulo_id: string
      codigo: string
      nombre: string
      cantidad: number
      origen: "reserva" | "pedido"
      id: string
      numero: string
      fecha_inicio: string
      fecha_fin: string
      estado: string
      cliente: string
    }[] = []

    const { data: itemsRes, error: reservasError } = await supabase
      .from("items_reserva")
      .select(
        "id, cantidad, articulo_id, articulo_codigo, articulo_nombre, reservas!inner(id, numero_reserva, fecha_inicio, fecha_fin, estado, cliente_nombre, cliente_empresa)",
      )
      .not("reservas.estado", "in", listaFiltro(RESERVAS_QUE_NO_OCUPAN))
      .gte("reservas.fecha_fin", fechaInicio)
      .lte("reservas.fecha_inicio", fechaFin)
    if (reservasError) {
      registrarErrorServidor("[getDisponibilidadArticulos] Error obteniendo reservas:", reservasError)
    }
    for (const it of (itemsRes as any[]) || []) {
      const r = Array.isArray(it.reservas) ? it.reservas[0] : it.reservas
      if (!r) continue
      ocupaciones.push({
        articulo_id: it.articulo_id,
        codigo: it.articulo_codigo || "",
        nombre: it.articulo_nombre || "",
        cantidad: Number(it.cantidad) || 1,
        origen: "reserva",
        id: r.id,
        numero: r.numero_reserva || "",
        fecha_inicio: r.fecha_inicio,
        fecha_fin: r.fecha_fin,
        estado: r.estado,
        cliente: r.cliente_nombre || r.cliente_empresa || "Cliente desconocido",
      })
    }

    try {
      const { data: itemsPed, error: pedErr } = await supabase
        .from("items_pedido")
        .select(
          "id, cantidad, articulo_id, articulo_codigo, articulo_nombre, pedidos!inner(id, numero_pedido, fecha_inicio, fecha_fin, estado, cliente_nombre, cliente_empresa)",
        )
        .not("pedidos.estado", "in", listaFiltro(PEDIDOS_QUE_NO_OCUPAN))
        .gte("pedidos.fecha_fin", fechaInicio)
        .lte("pedidos.fecha_inicio", fechaFin)
      if (pedErr) registrarErrorServidor("[getDisponibilidadArticulos] Error obteniendo pedidos:", pedErr)
      for (const it of (itemsPed as any[]) || []) {
        const r = Array.isArray(it.pedidos) ? it.pedidos[0] : it.pedidos
        if (!r) continue
        ocupaciones.push({
          articulo_id: it.articulo_id,
          codigo: it.articulo_codigo || "",
          nombre: it.articulo_nombre || "",
          cantidad: Number(it.cantidad) || 1,
          origen: "pedido",
          id: r.id,
          numero: r.numero_pedido || "",
          fecha_inicio: r.fecha_inicio,
          fecha_fin: r.fecha_fin,
          estado: r.estado,
          cliente: r.cliente_nombre || r.cliente_empresa || "Cliente desconocido",
        })
      }
    } catch (e) {
      registrarErrorServidor("[getDisponibilidadArticulos] pedidos no disponibles:", e)
    }

    // 3. Calcular disponibilidad por artículo
    const articulosConDisponibilidad = articulos.map((articulo: any) => {
      const entidades = articulo.entidades_articulos || []
      const totalEntidades = entidades.length

      // Ocupaciones de este artículo (reservas y pedidos que se solapan con el rango)
      const reservasArticulo = ocupaciones.filter((o) => o.articulo_id === articulo.id)

      // Asignación por intervalos: cada unidad reservada va a una unidad física libre en esas fechas
      const dIni = (o: any) => String(o.fecha_inicio || "").slice(0, 10)
      const dFin = (o: any) => String(o.fecha_fin || o.fecha_inicio || "").slice(0, 10)
      const solapa = (x: any, y: any) => dIni(x) <= dFin(y) && dIni(y) <= dFin(x)
      const esUnidad = (codigo: string, o: any) => !!codigo && (o.codigo === codigo || o.nombre.endsWith(` ${codigo}`))
      const porEntidad: (typeof ocupaciones)[number][][] = entidades.map(() => [])
      const ordenadas = [...reservasArticulo].sort((x, y) => dIni(x).localeCompare(dIni(y)))
      for (const o of ordenadas) {
        for (let n = 0; n < o.cantidad; n++) {
          const libre = (lista: typeof ocupaciones) => !lista.some((q) => solapa(q, o))
          // Si se alquiló una unidad concreta (su número está en la línea), se ocupa esa
          let destino = porEntidad.findIndex((lista, i) => libre(lista) && esUnidad(entidades[i].codigo_unico, o))
          if (destino < 0) destino = porEntidad.findIndex(libre)
          if (destino < 0) {
            // Sobre-reserva: va a la unidad con menos ocupaciones
            let min = 0
            porEntidad.forEach((l, i) => {
              if (l.length < porEntidad[min].length) min = i
            })
            destino = min
          }
          if (porEntidad[destino] && !porEntidad[destino].includes(o)) porEntidad[destino].push(o)
        }
      }

      // Disponibles = unidades libres durante TODO el rango consultado
      const ocupadasEnRango = porEntidad.filter((l) => l.length > 0).length
      const disponibles = Math.max(0, totalEntidades - Math.max(ocupadasEnRango, 0))

      const entidadesConEstado = entidades.map((entidad: any, index: number) => {
        const lista = porEntidad[index] || []
        return {
          id: entidad.id,
          codigo: entidad.codigo_unico,
          estado: entidad.estado,
          disponible: lista.length === 0 && entidad.estado === "disponible",
          reservas: lista.map((o) => ({
            id: o.id,
            numero: o.numero,
            origen: o.origen,
            fechaInicio: o.fecha_inicio || "",
            fechaFin: o.fecha_fin || "",
            estado: o.estado || "",
            cliente: o.cliente,
          })),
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

    logger.log(
      `[getDisponibilidadArticulos] ${articulosConDisponibilidad.length} artículos con disponibilidad`
    )

    return { success: true, data: articulosConDisponibilidad }
  } catch (error) {
    registrarErrorServidor("[getDisponibilidadArticulos] Error:", error)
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
  const __auth = await exigirModulo(["reservas", "pedidos", "inventario", "articulos"], "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  try {
    const supabase = createAdminClient()
    if (!supabase) throw new Error("Supabase no configurado")

    const { data, error } = await supabase
      .from("categorias_articulos")
      .select("valor, nombre")
      .eq("activo", true)
      .order("nombre")

    if (error) {
      registrarErrorServidor("[getCategoriasArticulos] Error:", error)
      return { success: false, error: error.message }
    }

    return { success: true, data: (data || []).map((c: any) => ({ id: c.valor, nombre: c.nombre })) }
  } catch (error) {
    registrarErrorServidor("[getCategoriasArticulos] Error:", error)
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
  const __auth = await exigirModulo("reservas", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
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
      registrarErrorServidor("[crearReservaRapida] Error creando reserva:", reservaError)
      return { success: false, error: reservaError.message }
    }

    // 2. Obtener precio del artículo
    const { data: articulo, error: articuloError } = await supabase
      .from("articulos")
      .select("precio_alquiler")
      .eq("id", params.articuloId)
      .single()

    if (articuloError) {
      registrarErrorServidor("[crearReservaRapida] Error obteniendo artículo:", articuloError)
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
      registrarErrorServidor("[crearReservaRapida] Error creando item:", itemError)
      // Intentar eliminar la reserva creada
      await supabase.from("reservas").delete().eq("id", reserva.id)
      return { success: false, error: itemError.message }
    }

    // 5. Actualizar total de la reserva
    const total = (articulo.precio_alquiler || 0) * dias
    await supabase.from("reservas").update({ total }).eq("id", reserva.id)

    revalidatePath("/disponibilidad")
    revalidatePath("/reservas")

    logger.log("[crearReservaRapida] Reserva creada:", reserva.id)

    return { success: true, data: reserva }
  } catch (error) {
    registrarErrorServidor("[crearReservaRapida] Error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
    }
  }
}

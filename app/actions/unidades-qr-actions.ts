"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { exigirModulo, exigirServicios, getUsuarioActual } from "@/lib/auth-helpers"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MSG_TABLA = "Falta crear la tabla: ejecuta scripts/75-unidades-qr.sql en Supabase."
const faltaTabla = (e: any) => e?.code === "42P01" || /does not exist|schema cache|Could not find the table/i.test(String(e?.message || ""))
const nombre = (u: any) => (u ? [u.nombre, u.apellidos].filter(Boolean).join(" ") || u.username : null)

/** Acceso: quien hace servicios (conductores, admin) o quien gestiona artículos/pedidos. */
async function acceso(tipo: "ver" | "editar") {
  const s = await exigirServicios()
  if (s.ok) return s
  return exigirModulo(["articulos", "pedidos", "inventario"], tipo)
}

export interface UnidadQR {
  id: string
  codigo: string
  estado: string
  ubicacion: string | null
  articuloId: string
  articulo: string
}

/** Unidades para imprimir etiquetas (de un artículo o de todos los que tienen unidades). */
export async function getUnidadesParaEtiquetas(articuloId?: string): Promise<{ success: boolean; error?: string; unidades: UnidadQR[]; articulos: { id: string; nombre: string }[] }> {
  const a = await exigirModulo(["articulos", "inventario"], "ver")
  if (!a.ok) return { success: false, error: a.error, unidades: [], articulos: [] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", unidades: [], articulos: [] }
  let q = supabase.from("entidades_articulos").select("id, codigo_unico, estado, ubicacion, articulo_id, articulo:articulos(nombre)").limit(5000)
  if (articuloId && UUID.test(articuloId)) q = q.eq("articulo_id", articuloId)
  const { data, error } = await q
  if (error) return { success: false, error: error.message, unidades: [], articulos: [] }
  const unidades = ((data as any[]) || [])
    .map((u) => ({ id: u.id, codigo: u.codigo_unico, estado: u.estado, ubicacion: u.ubicacion, articuloId: u.articulo_id, articulo: u.articulo?.nombre || "" }))
    .sort((x, y) => (x.articulo + x.codigo).localeCompare(y.articulo + y.codigo, "es", { numeric: true }))
  const articulos = [...new Map(unidades.map((u) => [u.articuloId, { id: u.articuloId, nombre: u.articulo }])).values()].sort((x, y) => x.nombre.localeCompare(y.nombre, "es"))
  return { success: true, unidades, articulos }
}

export interface FichaUnidad extends UnidadQR {
  movimientos: { fecha: string; accion: string; albaran: string; usuario: string | null }[]
  /** Servicios pendientes de hoy en los que encaja esta unidad (mismo artículo) */
  servicios: { albaranId: string; numero: string; tipo: string; cliente: string; fecha: string }[]
}

/** Ficha de una unidad (al escanear su QR): datos, últimos movimientos y servicios de hoy donde usarla. */
export async function getFichaUnidad(id: string): Promise<{ success: boolean; error?: string; ficha?: FichaUnidad }> {
  const a = await acceso("ver")
  if (!a.ok) return { success: false, error: a.error }
  if (!UUID.test(id)) return { success: false, error: "Código QR no válido" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { data: u } = await supabase.from("entidades_articulos").select("id, codigo_unico, estado, ubicacion, articulo_id, articulo:articulos(nombre)").eq("id", id).maybeSingle()
  if (!u) return { success: false, error: "Esta etiqueta no corresponde a ninguna unidad" }

  const { data: movs } = await supabase
    .from("albaran_unidades")
    .select("creado_en, accion, usuario_nombre, albaran:albaranes(numero_albaran)")
    .eq("entidad_id", id)
    .order("creado_en", { ascending: false })
    .limit(10)

  // Servicios de hoy (o vencidos sin hacer) con ese artículo, del conductor si es conductor
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
  const usuario = await getUsuarioActual()
  const soloMios = !usuario?.roles?.includes("admin") && usuario?.roles?.includes("conductor")
  let qa = supabase
    .from("albaranes")
    .select("id, numero_albaran, tipo, estado, fecha_entrega, responsable_entrega, pedido:pedidos(cliente_nombre, fecha_inicio, fecha_fin, items_pedido(articulo_id))")
    .not("estado", "in", "(entregado,facturado,completado,recogido,cancelado,anulado)")
    .order("created_at", { ascending: false })
    .limit(300)
  if (soloMios && usuario?.id) qa = qa.eq("responsable_entrega", usuario.id)
  const { data: albs } = await qa
  const servicios = ((albs as any[]) || [])
    .filter((al) => (al.pedido?.items_pedido || []).some((i: any) => i.articulo_id === (u as any).articulo_id))
    .map((al) => {
      const recogida = /recog|retir/i.test(String(al.tipo || ""))
      const fecha = String(al.fecha_entrega || (recogida ? al.pedido?.fecha_fin : al.pedido?.fecha_inicio) || "").slice(0, 10)
      return { albaranId: al.id, numero: al.numero_albaran, tipo: recogida ? "recogida" : "entrega", cliente: al.pedido?.cliente_nombre || "", fecha }
    })
    .filter((s) => s.fecha && s.fecha <= hoy)
    .slice(0, 10)

  return {
    success: true,
    ficha: {
      id: (u as any).id,
      codigo: (u as any).codigo_unico,
      estado: (u as any).estado,
      ubicacion: (u as any).ubicacion,
      articuloId: (u as any).articulo_id,
      articulo: (u as any).articulo?.nombre || "",
      movimientos: ((movs as any[]) || []).map((m) => ({ fecha: m.creado_en, accion: m.accion, albaran: m.albaran?.numero_albaran || "", usuario: m.usuario_nombre })),
      servicios,
    },
  }
}

/**
 * Registra que una unidad se entrega o recoge en un albarán (al escanear su QR).
 * Entrega → la unidad pasa a «alquilado»; recogida → «disponible».
 */
export async function registrarUnidadEnAlbaran(albaranId: string, unidadId: string): Promise<{ success: boolean; error?: string; codigo?: string; articulo?: string; accion?: string; repetida?: boolean }> {
  const a = await acceso("editar")
  if (!a.ok) return { success: false, error: a.error }
  if (!UUID.test(albaranId) || !UUID.test(unidadId)) return { success: false, error: "Código QR no válido" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  const [{ data: al }, { data: u }] = await Promise.all([
    supabase.from("albaranes").select("id, tipo, responsable_entrega, pedido:pedidos(items_pedido(articulo_id))").eq("id", albaranId).maybeSingle(),
    supabase.from("entidades_articulos").select("id, codigo_unico, articulo_id, articulo:articulos(nombre)").eq("id", unidadId).maybeSingle(),
  ])
  if (!al) return { success: false, error: "Servicio no encontrado" }
  if (!u) return { success: false, error: "Esta etiqueta no corresponde a ninguna unidad" }
  const usuario = a.usuario as any
  if (usuario?.roles?.includes("conductor") && !usuario?.roles?.includes("admin") && (al as any).responsable_entrega && String((al as any).responsable_entrega) !== String(usuario.id)) {
    return { success: false, error: "Este servicio está asignado a otro conductor" }
  }
  const articulos = new Set(((al as any).pedido?.items_pedido || []).map((i: any) => i.articulo_id))
  const articulo = (u as any).articulo?.nombre || ""
  if (articulos.size && !articulos.has((u as any).articulo_id)) {
    return { success: false, error: `${(u as any).codigo_unico} (${articulo}) no está en este pedido` }
  }
  const accion = /recog|retir/i.test(String((al as any).tipo || "")) ? "recogida" : "entrega"
  const { error } = await supabase.from("albaran_unidades").insert({
    albaran_id: albaranId,
    entidad_id: unidadId,
    accion,
    usuario_id: usuario?.id || null,
    usuario_nombre: nombre(usuario),
  })
  if (error) {
    if ((error as any).code === "23505") return { success: true, repetida: true, codigo: (u as any).codigo_unico, articulo, accion }
    return { success: false, error: faltaTabla(error) ? MSG_TABLA : "No se pudo registrar la unidad" }
  }
  await supabase.from("entidades_articulos").update({ estado: accion === "entrega" ? "alquilado" : "disponible" }).eq("id", unidadId)
  return { success: true, codigo: (u as any).codigo_unico, articulo, accion }
}

/** Unidades ya escaneadas en un albarán. */
export async function getUnidadesDeAlbaran(albaranId: string): Promise<{ codigo: string; articulo: string; accion: string }[]> {
  const a = await acceso("ver")
  if (!a.ok || !UUID.test(albaranId)) return []
  const supabase = createAdminClient()
  if (!supabase) return []
  const { data } = await supabase
    .from("albaran_unidades")
    .select("accion, unidad:entidades_articulos(codigo_unico, articulo:articulos(nombre))")
    .eq("albaran_id", albaranId)
    .order("creado_en")
  return ((data as any[]) || []).map((r) => ({ codigo: r.unidad?.codigo_unico || "", articulo: r.unidad?.articulo?.nombre || "", accion: r.accion }))
}

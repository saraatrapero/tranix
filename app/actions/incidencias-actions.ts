"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { msgTabla } from "@/lib/modulos-extra"
import { revalidatePath } from "next/cache"

const num = (v: any) => {
  const n = Number(String(v ?? "").replace(",", "."))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

/** Pedidos recientes con sus artículos, para asociar incidencias y fianzas */
export async function getPedidosParaSelector() {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] as any[] }
  const { data: pedidos } = await supabase
    .from("pedidos")
    .select("id, numero_pedido, cliente_id, cliente_nombre, cliente_empresa, items_pedido(articulo_id)")
    .order("created_at", { ascending: false })
    .limit(200)
  const ids = [...new Set((pedidos || []).flatMap((p: any) => (p.items_pedido || []).map((i: any) => i.articulo_id)).filter(Boolean))]
  const nombres = new Map<string, string>()
  if (ids.length) {
    const { data: arts } = await supabase.from("articulos").select("id, nombre").in("id", ids as string[])
    for (const a of (arts as any[]) || []) nombres.set(a.id, a.nombre)
  }
  const data = (pedidos || []).map((p: any) => ({
    id: p.id,
    numero_pedido: p.numero_pedido,
    cliente_id: p.cliente_id,
    cliente_nombre: p.cliente_nombre || p.cliente_empresa || "",
    articulos: [...new Map((p.items_pedido || []).filter((i: any) => i.articulo_id).map((i: any) => [i.articulo_id, { id: i.articulo_id, nombre: nombres.get(i.articulo_id) || "Artículo" }])).values()],
  }))
  return { success: true, data }
}

export async function getIncidencias() {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] as any[] }
  const { data, error } = await supabase.from("incidencias").select("*").order("created_at", { ascending: false }).limit(500)
  if (error) return { success: false, error: msgTabla(error) || "No se pudieron cargar las incidencias", data: [] as any[] }
  return { success: true, data: data || [] }
}

export async function crearIncidencia(formData: FormData): Promise<{ success: boolean; error?: string }> {
  const __auth = await exigirModulo("pedidos", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  const fotos: string[] = []
  for (const f of formData.getAll("fotos")) {
    if (!(f instanceof File) || f.size === 0) continue
    if (!f.type.startsWith("image/") || f.size > 8 * 1024 * 1024) continue
    const ext = f.type.includes("png") ? "png" : "jpg"
    const ruta = `incidencias/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    const { error } = await supabase.storage.from("imagenes").upload(ruta, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false })
    if (!error) fotos.push(supabase.storage.from("imagenes").getPublicUrl(ruta).data.publicUrl)
  }

  const fila = {
    pedido_id: String(formData.get("pedido_id") || "") || null,
    numero_pedido: String(formData.get("numero_pedido") || "") || null,
    cliente_id: String(formData.get("cliente_id") || "") || null,
    cliente_nombre: String(formData.get("cliente_nombre") || "") || null,
    articulo_id: String(formData.get("articulo_id") || "") || null,
    articulo_nombre: String(formData.get("articulo_nombre") || "").trim() || null,
    tipo: String(formData.get("tipo") || "roto"),
    descripcion: String(formData.get("descripcion") || "").trim() || null,
    coste: num(formData.get("coste")),
    cargo_cliente: formData.get("cargo_cliente") === "1",
    fotos,
  }
  if (!fila.articulo_nombre && !fila.descripcion) return { success: false, error: "Indica el artículo o describe la incidencia" }
  const { error } = await supabase.from("incidencias").insert([fila])
  if (error) return { success: false, error: msgTabla(error) || "No se pudo guardar la incidencia" }
  revalidatePath("/incidencias")
  return { success: true }
}

export async function actualizarIncidencia(id: string, cambios: { estado?: string; coste?: number; cargo_cliente?: boolean }) {
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const upd: any = { updated_at: new Date().toISOString() }
  if (cambios.estado && ["abierta", "cargada", "resuelta"].includes(cambios.estado)) upd.estado = cambios.estado
  if (cambios.coste !== undefined) upd.coste = num(cambios.coste)
  if (cambios.cargo_cliente !== undefined) upd.cargo_cliente = !!cambios.cargo_cliente
  const { error } = await supabase.from("incidencias").update(upd).eq("id", id)
  if (error) return { success: false, error: "No se pudo actualizar" }
  revalidatePath("/incidencias")
  return { success: true }
}

export async function getFianzas() {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] as any[] }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] as any[] }
  const { data, error } = await supabase.from("fianzas").select("*").order("created_at", { ascending: false }).limit(500)
  if (error) return { success: false, error: msgTabla(error) || "No se pudieron cargar las fianzas", data: [] as any[] }
  return { success: true, data: data || [] }
}

export async function crearFianza(d: { pedido_id: string; numero_pedido: string; cliente_id?: string; cliente_nombre?: string; importe: number; notas?: string }) {
  const __auth = await exigirModulo("pedidos", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  if (!(num(d.importe) > 0)) return { success: false, error: "Indica el importe de la fianza" }
  const { error } = await supabase.from("fianzas").insert([{ ...d, importe: num(d.importe), cliente_id: d.cliente_id || null, notas: d.notas || null }])
  if (error) return { success: false, error: msgTabla(error) || "No se pudo guardar la fianza" }
  revalidatePath("/incidencias")
  return { success: true }
}

/** Devuelve la fianza entera o la aplica (total o parcialmente) a daños. */
export async function resolverFianza(id: string, estado: "devuelta" | "aplicada", importeAplicado = 0) {
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase
    .from("fianzas")
    .update({ estado, importe_aplicado: estado === "aplicada" ? num(importeAplicado) : 0, updated_at: new Date().toISOString() })
    .eq("id", id)
  if (error) return { success: false, error: "No se pudo actualizar la fianza" }
  revalidatePath("/incidencias")
  return { success: true }
}

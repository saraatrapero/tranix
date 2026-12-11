"use server"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { msgTabla } from "@/lib/modulos-extra"
import { revalidatePath } from "next/cache"

/** Datos para generar el contrato de alquiler de un pedido. */
export async function getContratoDatos(pedidoId: string) {
  const __auth = await exigirModulo("pedidos", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }

  const { data: p } = await supabase.from("pedidos").select("*, items_pedido(*), extras_pedido(*)").eq("id", pedidoId).single()
  if (!p) return { success: false, error: "No se encontró el pedido" }

  const ids = [...new Set(((p as any).items_pedido || []).map((i: any) => i.articulo_id).filter(Boolean))]
  const nombres = new Map<string, string>()
  if (ids.length) {
    const { data: arts } = await supabase.from("articulos").select("id, nombre").in("id", ids as string[])
    for (const a of (arts as any[]) || []) nombres.set(a.id, a.nombre)
  }
  const { data: emp } = await supabase.from("configuracion_empresa").select("*").limit(1).maybeSingle()

  let contrato: any = null
  const { data: c, error } = await supabase.from("contratos").select("firmante, firma, firmado_en").eq("pedido_id", pedidoId).maybeSingle()
  if (!error) contrato = c
  const aviso = error ? msgTabla(error) || undefined : undefined

  const pe: any = p
  return {
    success: true,
    aviso,
    empresa: {
      nombre: (emp as any)?.nombre_empresa || "Tranix",
      nif: (emp as any)?.nif || "",
      direccion: (emp as any)?.direccion || "",
      telefono: (emp as any)?.telefono || "",
      email: (emp as any)?.email || "",
    },
    pedido: {
      id: pe.id,
      numero: pe.numero_pedido,
      cliente: pe.cliente_nombre || "",
      empresaCliente: pe.cliente_empresa || "",
      nif: pe.cliente_nif || "",
      telefono: pe.cliente_telefono || "",
      email: pe.cliente_email || "",
      evento: pe.nombre_evento || "",
      direccion: [pe.calle, pe.codigo_postal, pe.ciudad].filter(Boolean).join(", "),
      inicio: pe.fecha_inicio,
      fin: pe.fecha_fin,
      subtotal: Number(pe.subtotal) || 0,
      iva: Number(pe.iva) || 0,
      total: Number(pe.total) || 0,
      items: (pe.items_pedido || []).map((i: any) => ({
        nombre: nombres.get(i.articulo_id) || i.articulo_nombre || "Artículo",
        cantidad: i.cantidad,
        precio: Number(i.precio_unitario) || 0,
        subtotal: Number(i.subtotal) || 0,
      })),
      extras: (pe.extras_pedido || []).map((x: any) => ({ nombre: x.nombre, subtotal: Number(x.subtotal) || 0 })),
    },
    contrato,
  }
}

export async function firmarContrato(pedidoId: string, firmante: string, firma: string): Promise<{ success: boolean; error?: string }> {
  const __auth = await exigirModulo("pedidos", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  if (!firmante.trim()) return { success: false, error: "Escribe el nombre de quien firma" }
  if (!/^data:image\/png;base64,/.test(firma) || firma.length > 600_000) return { success: false, error: "Firma no válida" }
  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado" }
  const { error } = await supabase
    .from("contratos")
    .upsert([{ pedido_id: pedidoId, firmante: firmante.trim(), firma, firmado_en: new Date().toISOString() }], { onConflict: "pedido_id" })
  if (error) return { success: false, error: msgTabla(error) || "No se pudo guardar la firma" }
  revalidatePath(`/pedidos/${pedidoId}/contrato`)
  return { success: true }
}

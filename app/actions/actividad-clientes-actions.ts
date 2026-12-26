"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo, getUsuarioActual } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"

export interface MovimientoCliente {
  id: string
  numero: string
  estado: string
  fecha: string // fecha del movimiento (para ordenar)
  detalle: string
  total?: number
  ruta?: string
}

export interface ClienteActividad {
  clave: string
  clienteId: string | null
  nombre: string
  empresa: string
  ultimoMovimiento: string
  reservas: MovimientoCliente[]
  pedidos: MovimientoCliente[]
  albaranes: MovimientoCliente[]
  facturas: MovimientoCliente[]
}

const norm = (v: any) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ")
const dia = (v: any) => (v ? String(v) : "")
const rango = (a: any, b: any) => (a && b && String(a).slice(0, 10) !== String(b).slice(0, 10) ? `${String(a).slice(0, 10)} → ${String(b).slice(0, 10)}` : String(a || "").slice(0, 10))

/** Todos los clientes con su actividad (reservas, pedidos, albaranes, facturas), ordenados por el último movimiento. */
export async function getActividadPorCliente(): Promise<{ success: boolean; error?: string; data: ClienteActividad[] }> {
  const permRes = await exigirModulo("reservas", "ver")
  const permPed = await exigirModulo("pedidos", "ver")
  const permFac = await exigirModulo("facturacion", "ver")
  if (!permRes.ok && !permPed.ok && !permFac.ok) return { success: false, error: permRes.error, data: [] }

  const supabase = createAdminClient()
  if (!supabase) return { success: false, error: "Supabase no configurado", data: [] }

  // Un conductor "solo asignados" no ve facturación completa
  let verFacturacion = permFac.ok
  if (verFacturacion) {
    const u: any = await getUsuarioActual()
    if (u?.permisos?.facturacion?.solo_asignados) verFacturacion = false
  }

  try {
    const [res, ped, fac, alb, cli] = await Promise.all([
      permRes.ok ? supabase.from("reservas").select("*").order("created_at", { ascending: false }).limit(1500) : Promise.resolve({ data: [] as any[] }),
      permPed.ok ? supabase.from("pedidos").select("*").order("created_at", { ascending: false }).limit(1500) : Promise.resolve({ data: [] as any[] }),
      verFacturacion ? supabase.from("facturas").select("*").order("created_at", { ascending: false }).limit(1500) : Promise.resolve({ data: [] as any[] }),
      verFacturacion ? supabase.from("albaranes").select("*").order("created_at", { ascending: false }).limit(1500) : Promise.resolve({ data: [] as any[] }),
      supabase.from("clientes").select("id, nombre, apellidos, empresa").limit(5000),
    ])

    const clientes = new Map<string, { nombre: string; empresa: string }>()
    for (const c of (cli.data as any[]) || []) {
      clientes.set(c.id, { nombre: `${c.nombre || ""} ${c.apellidos || ""}`.trim(), empresa: c.empresa || "" })
    }

    const grupos = new Map<string, ClienteActividad>()
    const grupo = (clienteId: string | null, nombre: string, empresa: string): ClienteActividad => {
      const clave = clienteId ? `id:${clienteId}` : `n:${norm(nombre || empresa) || "sin-cliente"}`
      let g = grupos.get(clave)
      if (!g) {
        const c = clienteId ? clientes.get(clienteId) : undefined
        g = {
          clave,
          clienteId,
          nombre: c?.nombre || nombre || empresa || "Sin cliente",
          empresa: c?.empresa || empresa || "",
          ultimoMovimiento: "",
          reservas: [],
          pedidos: [],
          albaranes: [],
          facturas: [],
        }
        grupos.set(clave, g)
      }
      return g
    }
    const toca = (g: ClienteActividad, f: string) => {
      if (f && f > g.ultimoMovimiento) g.ultimoMovimiento = f
    }

    for (const r of (res.data as any[]) || []) {
      const g = grupo(r.cliente_id || null, r.cliente_nombre, r.cliente_empresa)
      const fecha = dia(r.updated_at || r.created_at)
      g.reservas.push({
        id: r.id,
        numero: r.numero_reserva || "Reserva",
        estado: r.estado || "",
        fecha,
        detalle: [r.nombre_evento, rango(r.fecha_inicio, r.fecha_fin)].filter(Boolean).join(" · "),
        total: Number(r.total) || undefined,
        ruta: `/reservas/${r.id}`,
      })
      toca(g, fecha)
    }

    const pedidoCliente = new Map<string, { clienteId: string | null; nombre: string; empresa: string; numero: string }>()
    for (const p of (ped.data as any[]) || []) {
      const clienteId = p.cliente_id || null
      pedidoCliente.set(p.id, { clienteId, nombre: p.cliente_nombre || "", empresa: p.cliente_empresa || "", numero: p.numero_pedido || "" })
      const g = grupo(clienteId, p.cliente_nombre, p.cliente_empresa)
      const fecha = dia(p.updated_at || p.created_at)
      g.pedidos.push({
        id: p.id,
        numero: p.numero_pedido || "Pedido",
        estado: p.estado || "",
        fecha,
        detalle: [p.nombre_evento, rango(p.fecha_inicio, p.fecha_fin)].filter(Boolean).join(" · "),
        total: Number(p.total) || undefined,
        ruta: `/pedidos/${p.id}`,
      })
      toca(g, fecha)
    }

    for (const a of (alb.data as any[]) || []) {
      const pc = a.pedido_id ? pedidoCliente.get(a.pedido_id) : undefined
      const g = grupo(pc?.clienteId || a.cliente_id || null, pc?.nombre || "", pc?.empresa || "")
      const fecha = dia(a.updated_at || a.created_at || a.fecha_emision)
      g.albaranes.push({
        id: a.id,
        numero: a.numero_albaran || "Albarán",
        estado: a.estado || "",
        fecha,
        detalle: [a.tipo, pc?.numero, a.direccion_entrega].filter(Boolean).join(" · "),
        ruta: "/facturacion",
      })
      toca(g, fecha)
    }

    for (const f of (fac.data as any[]) || []) {
      const g = grupo(f.cliente_id || null, f.cliente_nombre, f.cliente_empresa)
      const fecha = dia(f.updated_at || f.created_at || f.fecha_emision)
      g.facturas.push({
        id: f.id,
        numero: f.numero_factura || "Factura",
        estado: f.estado || "",
        fecha,
        detalle: String(f.fecha_emision || "").slice(0, 10),
        total: Number(f.total) || undefined,
        ruta: "/facturacion",
      })
      toca(g, fecha)
    }

    const data = [...grupos.values()].sort((a, b) => (b.ultimoMovimiento || "").localeCompare(a.ultimoMovimiento || ""))
    for (const g of data) for (const k of ["reservas", "pedidos", "albaranes", "facturas"] as const) g[k].sort((x, y) => y.fecha.localeCompare(x.fecha))
    return { success: true, data }
  } catch (e) {
    registrarErrorServidor("[actividad-clientes] error", e)
    return { success: false, error: "No se pudo cargar la actividad de los clientes", data: [] }
  }
}

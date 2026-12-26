"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { getServicios } from "@/app/actions/servicios-actions"
import { getFlotaEstado } from "@/app/actions/flota-actions"
import { cargarResumenDeuda } from "@/lib/deuda-server"
import eventosProspeccion from "@/data/prospeccion/eventos.json"

const hoyMadrid = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d)
const sumarDias = (iso: string, n: number) => new Date(new Date(iso + "T12:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10)
const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta + "T12:00:00Z") - Date.parse(desde.slice(0, 10) + "T12:00:00Z")) / 86400000)

export interface PanelHoy {
  hoy: string
  manana: string
  servicios?: {
    id: string
    dia: "hoy" | "manana"
    tipo: string
    detalle: string
    cliente: string
    direccion: string
    horario: string
    conductor: string
    numeroPedido: string
    pedidoId: string
  }[]
  deuda?: { totalVencido: number; facturasVencidas: number; clientes: { nombre: string; vencido: number; dias: number }[] }
  presupuestos?: { id: string; numero: string; cliente: string; fechaInicio: string; diasEsperando: number; total: number }[]
  flota?: { enRuta: number; total: number; vehiculos: { nombre: string; estado: string }[] }
  eventos?: { id: string; evento: string; fecha: string; lugar: string; dias: number }[]
}

/**
 * Portada «Hoy»: entregas y recogidas, cobros vencidos, presupuestos sin firmar,
 * camiones en ruta y eventos próximos. Cada bloque solo aparece si el usuario tiene permiso.
 */
export async function getPanelHoy(): Promise<PanelHoy> {
  const hoy = hoyMadrid()
  const manana = sumarDias(hoy, 1)
  const panel: PanelHoy = { hoy, manana }

  const [serv, fact, resv, ped, cli] = await Promise.all([
    getServicios(hoy, manana).catch(() => null),
    exigirModulo("facturacion", "ver"),
    exigirModulo("reservas", "ver"),
    exigirModulo("pedidos", "ver"),
    exigirModulo("clientes", "ver"),
  ])

  if (serv?.success) {
    panel.servicios = serv.servicios
      .filter((s) => !s.sinFecha && s.categoria !== "realizado" && (s.fecha === hoy || s.fecha === manana))
      .sort((a, b) => (a.fecha + a.horario).localeCompare(b.fecha + b.horario))
      .map((s) => ({
        id: s.id,
        dia: s.fecha === hoy ? "hoy" : "manana",
        tipo: s.tipo,
        detalle: s.servicioDetalle,
        cliente: s.cliente,
        direccion: s.direccion,
        horario: s.horario,
        conductor: s.conductor,
        numeroPedido: s.numeroPedido,
        pedidoId: s.pedidoId,
      }))
  }

  if (fact.ok) {
    try {
      const d = await cargarResumenDeuda()
      panel.deuda = {
        totalVencido: d.totalVencido,
        facturasVencidas: d.numFacturasVencidas,
        clientes: d.clientes
          .filter((c) => c.vencido > 0)
          .slice(0, 5)
          .map((c) => ({ nombre: c.cliente?.nombre || "Sin cliente", vencido: c.vencido, dias: c.maxDiasVencida })),
      }
    } catch {
      /* sin datos de deuda */
    }
  }

  if (resv.ok) {
    const supabase = createAdminClient()
    if (supabase) {
      const { data } = await supabase
        .from("reservas")
        .select("id, numero_reserva, cliente_nombre, fecha_inicio, created_at, total, firma_cliente, fecha_firma")
        .eq("estado", "provisional")
        .gte("fecha_inicio", hoy)
        .order("created_at", { ascending: true })
        .limit(50)
      panel.presupuestos = ((data as any[]) || [])
        .filter((r) => !r.firma_cliente && !r.fecha_firma)
        .slice(0, 8)
        .map((r) => ({
          id: r.id,
          numero: r.numero_reserva || r.id.slice(0, 8),
          cliente: r.cliente_nombre || "",
          fechaInicio: String(r.fecha_inicio || "").slice(0, 10),
          diasEsperando: r.created_at ? diasEntre(String(r.created_at), hoy) : 0,
          total: Number(r.total || 0),
        }))
    }
  }

  if (ped.ok) {
    const f = await getFlotaEstado().catch(() => null)
    if (f && !f.error && f.vehiculos.length) {
      panel.flota = {
        enRuta: f.vehiculos.filter((v) => v.estado === "moviendo").length,
        total: f.vehiculos.length,
        vehiculos: f.vehiculos.map((v) => ({ nombre: v.alias || v.matricula, estado: v.estado })),
      }
    }
  }

  if (cli.ok) {
    const limite = sumarDias(hoy, 30)
    panel.eventos = (eventosProspeccion as any[])
      .filter((e) => e.fecha && e.fecha >= hoy && e.fecha <= limite)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .slice(0, 8)
      .map((e) => ({ id: e.id, evento: e.evento, fecha: e.fecha, lugar: e.lugar, dias: diasEntre(hoy, e.fecha) }))
  }

  return panel
}

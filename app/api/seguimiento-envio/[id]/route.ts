import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { estadoTokenSeguimiento } from "@/lib/session"

export const dynamic = "force-dynamic"

/** Seguimiento público de un envío. Solo expone estado, ETA y una posición aproximada. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const t = new URL(req.url).searchParams.get("t")
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Enlace no válido" }, { status: 400 })
  const est = await estadoTokenSeguimiento(id, t)
  if (est !== "valido") return NextResponse.json({ error: est === "caducado" ? "El enlace ha caducado" : "Enlace no válido" }, { status: 403 })
  const sb = createAdminClient()
  if (!sb) return NextResponse.json({ error: "No disponible" }, { status: 503 })

  const { data: a } = await sb.from("albaranes").select("id, estado, firma_cliente, fecha_entrega, responsable_entrega, numero_albaran, pedido:pedidos(nombre_evento)").eq("id", id).maybeSingle()
  if (!a) return NextResponse.json({ error: "No encontrado" }, { status: 404 })
  const evento = (a as any).pedido?.nombre_evento || ""
  const base = { numero: (a as any).numero_albaran || "", evento }
  if (a.firma_cliente || ["entregado", "facturado", "completado", "recogido"].includes(String(a.estado || "").toLowerCase()))
    return NextResponse.json({ ...base, estado: "entregado" })

  const { data: e } = await sb.from("gps_eta").select("*").eq("albaran_id", id).maybeSingle()
  if (!e || !e.vehiculo_id) return NextResponse.json({ ...base, estado: "pendiente" })
  if (e.estado === "llegado") return NextResponse.json({ ...base, estado: "llegado", llegada: e.llegada_real })
  const { data: u } = await sb.from("gps_ultima").select("lat, lng, ts").eq("vehiculo_id", e.vehiculo_id).maybeSingle()
  const fresca = u && Date.now() - new Date(u.ts).getTime() < 30 * 60000
  return NextResponse.json({
    ...base,
    estado: e.estado === "en_ruta" && fresca ? "en_ruta" : "pendiente",
    eta: e.estado === "en_ruta" && fresca ? e.eta : null,
    distancia_km: e.distancia_m != null && fresca ? Math.round(e.distancia_m / 100) / 10 : null,
    // posición aproximada (~100 m) y solo si el camión está activo
    camion: fresca && e.estado === "en_ruta" ? { lat: Math.round(u!.lat * 1000) / 1000, lng: Math.round(u!.lng * 1000) / 1000 } : null,
    destino: e.dest_lat != null && fresca ? { lat: Math.round(e.dest_lat * 1000) / 1000, lng: Math.round(e.dest_lng * 1000) / 1000 } : null,
  })
}

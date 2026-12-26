import { NextRequest } from "next/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { informeFirmaPresupuesto } from "@/lib/firma-presupuesto"

export const runtime = "nodejs"

/** Informe de evidencias de la firma del presupuesto (IP, fecha y hora, dispositivo, cronología). Solo administradores. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const usuario = await getUsuarioActual()
  if (!usuario?.roles?.includes("admin")) return new Response("Solo los administradores pueden ver este informe", { status: 403 })
  const r = await informeFirmaPresupuesto("presupuesto_reserva", id)
  if (!r.bytes) return new Response(r.error || "No disponible", { status: r.status })
  return new Response(Buffer.from(r.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${r.nombre}"`,
      "Cache-Control": "no-store",
    },
  })
}

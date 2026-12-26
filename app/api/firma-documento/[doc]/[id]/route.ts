import { NextRequest } from "next/server"
import { urlPublica } from "@/lib/url-publica"
import { accesoFirma } from "@/lib/firma-acceso"
import { tieneAccesoCodigo, esDocumentoFirma, UUID } from "@/lib/firma-codigo"
import { registrarEventoFirma } from "@/lib/firma-evidencias"

export const runtime = "nodejs"

/**
 * PDF del documento para que el cliente lo lea antes de firmar (ruta pública).
 * Solo con el código del móvil ya verificado en este navegador (o personal con acceso, en albaranes).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ doc: string; id: string }> }) {
  const { doc, id } = await params
  if (!esDocumentoFirma(doc) || !UUID.test(id)) return new Response("Documento no válido", { status: 404 })

  const permitido =
    doc === "albaran" ? (await accesoFirma(id, req.nextUrl.searchParams.get("t"), true)) === "ok" : await tieneAccesoCodigo(doc, id)
  if (!permitido) return new Response("Introduce primero el código que te hemos enviado al móvil.", { status: 403 })

  const ruta = doc === "albaran" ? `/api/albaranes/${id}/pdf` : doc === "presupuesto_pedido" ? `/api/pedidos/${id}/presupuesto` : `/api/reservas/${id}/presupuesto`
  const token = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  const r = await fetch(`${urlPublica(req)}${ruta}`, { headers: { "x-internal-token": token }, cache: "no-store" })
  if (!r.ok || !(r.headers.get("content-type") || "").includes("pdf")) return new Response("No se pudo generar el documento", { status: 502 })

  await registrarEventoFirma(id, "documento_visto", "cliente", null, doc)
  return new Response(await r.arrayBuffer(), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "no-store" },
  })
}

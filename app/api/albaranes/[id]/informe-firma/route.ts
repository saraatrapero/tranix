import { NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { exigirModulo } from "@/lib/auth-helpers"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import { leerEventosFirma } from "@/lib/firma-evidencias"
import { construirInformeFirma } from "@/lib/firma-informe"

export const runtime = "nodejs"

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: albaranId } = await params
  const auth = await exigirModulo("facturacion", "ver")
  if (!auth.ok) return new Response("No autorizado", { status: 401 })

  const supabase = createAdminClient()
  if (!supabase) return new Response("Base de datos no disponible", { status: 500 })

  const { data: albaran } = await supabase.from("albaranes").select("*, pedido:pedidos (*)").eq("id", albaranId).maybeSingle()
  if (!albaran) return new Response("Albarán no encontrado", { status: 404 })
  if (!albaran.firma_cliente) return new Response("Este albarán todavía no está firmado", { status: 409 })

  let firma: any = {}
  try {
    firma = JSON.parse(albaran.firma_cliente)
  } catch {
    /* firma antigua sin formato */
  }

  const eventos = await leerEventosFirma(albaranId)
  const { data: emp } = await getConfiguracionEmpresa().catch(() => ({ data: null as any }))
  const empresa = (emp as any)?.nombre || (emp as any)?.nombre_empresa || "Tranix"
  const cliente = albaran.pedido?.cliente_nombre || albaran.cliente_nombre || "-"

  const bytes = await construirInformeFirma({ albaranId, albaran, firma, eventos, empresa, cliente })
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="informe-firma-${albaran.numero_albaran || albaranId}.pdf"`,
      "Cache-Control": "no-store",
    },
  })
}

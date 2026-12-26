import { registrarErrorServidor } from "@/lib/errores-servidor"
import { NextRequest } from "next/server"
import { createAdminClient, shouldUseSupabase } from "@/lib/supabase/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { getConfiguracionEmpresa } from "@/app/actions/configuracion-empresa-actions"
import { generarCatalogoPdf } from "@/lib/catalogo-pdf"

/**
 * Catálogo PDF de artículos activos, con foto, descripción y precio.
 * GET /api/catalogo/pdf?categoria=Mobiliario   (categoria opcional)
 * Requiere usuario autenticado.
 */

const MAX_ARTICULOS = 300
const MAX_IMG_BYTES = 3_000_000

async function descargar(url: string): Promise<Uint8Array | null> {
  try {
    const u = new URL(url)
    if (u.protocol !== "https:") return null
    const r = await fetch(u, { signal: AbortSignal.timeout(6000) })
    if (!r.ok) return null
    const buf = new Uint8Array(await r.arrayBuffer())
    return buf.length > 0 && buf.length <= MAX_IMG_BYTES ? buf : null
  } catch {
    return null
  }
}

export async function GET(request: NextRequest) {
  const usuario = await getUsuarioActual()
  if (!usuario) return new Response("No autorizado", { status: 401 })
  if (!shouldUseSupabase()) return new Response("Modo demo no disponible", { status: 503 })

  const supabase = createAdminClient()
  if (!supabase) return new Response("Error de configuración", { status: 500 })

  const categoria = request.nextUrl.searchParams.get("categoria")?.trim() || null

  let q = supabase
    .from("articulos")
    .select("codigo, nombre, descripcion, categoria, precio_dia, precios, imagenes")
    .eq("activo", true)
    .order("categoria", { ascending: true })
    .order("nombre", { ascending: true })
    .limit(MAX_ARTICULOS)
  if (categoria) q = q.eq("categoria", categoria)

  const { data: articulos, error } = await q
  if (error) {
    registrarErrorServidor("[Catalogo PDF] Error:", error)
    return new Response("Error consultando artículos", { status: 500 })
  }

  // Descargar primera imagen de cada artículo (en lotes para no saturar)
  const urls = [...new Set((articulos || []).map((a: any) => a.imagenes?.[0]).filter(Boolean))] as string[]
  const imagenes = new Map<string, Uint8Array>()
  for (let i = 0; i < urls.length; i += 10) {
    const lote = urls.slice(i, i + 10)
    const res = await Promise.all(lote.map(descargar))
    lote.forEach((u, j) => res[j] && imagenes.set(u, res[j]!))
  }

  const { data: empresa } = await getConfiguracionEmpresa()
  const pdf = await generarCatalogoPdf(articulos || [], {
    titulo: categoria ? `Catalogo - ${categoria}` : "Catalogo de articulos",
    empresa: empresa?.nombre_empresa || "Tranix",
    imagenes,
    fecha: new Date().toLocaleDateString("es-ES"),
  })

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="catalogo.pdf"',
      "Cache-Control": "no-store",
    },
  })
}

export const dynamic = "force-dynamic"
export const maxDuration = 60

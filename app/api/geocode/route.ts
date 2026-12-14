import { NextRequest, NextResponse } from "next/server"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { buscarDirecciones, buscarPorCP, detalleCartoCiudad } from "@/lib/geocoding-server"

export const dynamic = "force-dynamic"

/**
 * Proxy de direcciones para los formularios (el navegador no puede llamar a servicios externos por la CSP).
 *  GET /api/geocode?q=calle mayor 1 madrid      -> { results: [...] }
 *  GET /api/geocode?id=...&type=...             -> { result: {...} }  (detalle de un candidato de CartoCiudad)
 *  GET /api/geocode?cp=28942                    -> { result: { municipio, provincia } | null }
 */
export async function GET(req: NextRequest) {
  const usuario = await getUsuarioActual()
  if (!usuario) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const p = req.nextUrl.searchParams
  const q = p.get("q")
  const id = p.get("id")
  const cp = p.get("cp")

  try {
    if (q !== null) {
      const results = await buscarDirecciones(q, 8)
      return NextResponse.json({ results })
    }
    if (id) {
      const result = await detalleCartoCiudad(id, p.get("type") || "")
      return NextResponse.json({ result })
    }
    if (cp) {
      return NextResponse.json({ result: await buscarPorCP(cp) })
    }
    return NextResponse.json({ error: "Falta q, id o cp" }, { status: 400 })
  } catch {
    return NextResponse.json({ results: [], result: null, error: "Servicio de direcciones no disponible" }, { status: 200 })
  }
}

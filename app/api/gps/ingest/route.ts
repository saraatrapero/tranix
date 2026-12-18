import { NextResponse } from "next/server"
import { timingSafeEqual } from "crypto"
import { normalizarEntrada } from "@/lib/gps/ingesta"
import { ingestarPosiciones, evaluarFlota } from "@/lib/gps/motor"

export const dynamic = "force-dynamic"
export const maxDuration = 30

function claveValida(req: Request, query: URLSearchParams): boolean {
  const secreto = process.env.GPS_INGEST_SECRET
  if (!secreto || secreto.length < 12) return false
  const recibida = query.get("key") || req.headers.get("x-gps-key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")
  const a = Buffer.from(recibida)
  const b = Buffer.from(secreto)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function manejar(req: Request) {
  const url = new URL(req.url)
  if (!process.env.GPS_INGEST_SECRET) return NextResponse.json({ ok: false, error: "GPS_INGEST_SECRET no configurado" }, { status: 503 })
  if (!claveValida(req, url.searchParams)) return NextResponse.json({ ok: false, error: "Clave no válida" }, { status: 401 })

  let body: any = null
  if (req.method === "POST") {
    const texto = await req.text()
    if (texto.length > 2_000_000) return NextResponse.json({ ok: false, error: "Cuerpo demasiado grande" }, { status: 413 })
    try {
      body = texto ? JSON.parse(texto) : null
    } catch {
      // formulario x-www-form-urlencoded (OsmAnd por POST)
      body = Object.fromEntries(new URLSearchParams(texto))
    }
  }
  const query = Object.fromEntries(url.searchParams)
  delete (query as any).key
  const posiciones = normalizarEntrada(body, query as Record<string, string>)
  try {
    const r = await ingestarPosiciones(posiciones)
    // Los agentes se evalúan con cada recepción (limitados a 1 vez cada ~40 s)
    const ev = await evaluarFlota().catch(() => null)
    return NextResponse.json({ ok: true, ...r, agentes: ev ? "evaluado" : "omitido" })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Error" }, { status: 500 })
  }
}

export const GET = manejar
export const POST = manejar

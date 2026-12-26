import { NextResponse } from "next/server"
import { isValidCronRequest } from "@/lib/cron-auth"
import { buscarLicitaciones } from "@/lib/licitaciones-sync"

export const dynamic = "force-dynamic"
export const maxDuration = 300

export async function GET(req: Request) {
  if (!isValidCronRequest(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const r = await buscarLicitaciones(100_000)
    return NextResponse.json({ ok: !r.errores.length, ...r }, { status: r.errores.length ? 502 : 200 })
  } catch (e: any) {
    console.error("[licitaciones] No se pudo buscar:", e?.message || e)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}

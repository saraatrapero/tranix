import { NextResponse } from "next/server"
import { isValidCronRequest } from "@/lib/cron-auth"
import { evaluarFlota, purgarPosiciones } from "@/lib/gps/motor"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(req: Request) {
  if (!isValidCronRequest(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const evaluacion = await evaluarFlota(true)
  const purgadas = await purgarPosiciones()
  return NextResponse.json({ ok: true, evaluacion, purgadas })
}

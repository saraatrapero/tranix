import { estadoTokenFirma, TTL_FIRMA_MS } from "@/lib/session"
import { exigirModulo, getUsuarioActual } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"

export type AccesoFirma = "ok" | "caducado" | "invalido"

/**
 * ¿Puede esta petición firmar/ver el albarán?
 * - enlace/QR vigente (10 min; `conTiempoExtra` permite terminar una firma ya empezada),
 * - personal con permiso de facturación,
 * - o el conductor al que está asignado el albarán.
 */
export async function accesoFirma(albaranId: string, token?: string | null, conTiempoExtra = false): Promise<AccesoFirma> {
  const est = await estadoTokenFirma(albaranId, token, conTiempoExtra ? TTL_FIRMA_MS : 0)
  if (est === "valido") return "ok"
  if ((await exigirModulo("facturacion", "ver")).ok) return "ok"
  const u = await getUsuarioActual()
  if (u?.id) {
    const supabase = createAdminClient()
    if (supabase) {
      const { data } = await supabase.from("albaranes").select("responsable_entrega").eq("id", albaranId).maybeSingle()
      if (data?.responsable_entrega && String(data.responsable_entrega) === String(u.id)) return "ok"
    }
  }
  return est === "caducado" ? "caducado" : "invalido"
}

export const msgAcceso = (a: AccesoFirma) => (a === "caducado" ? "Enlace de firma caducado" : "Enlace de firma no válido")

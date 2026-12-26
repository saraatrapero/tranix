import { estadoTokenFirma, TTL_FIRMA_MS } from "@/lib/session"
import { exigirModulo, getUsuarioActual } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { tieneAccesoCodigo } from "@/lib/firma-codigo"

export type AccesoFirma = "ok" | "caducado" | "invalido" | "codigo"

/**
 * ¿Puede esta petición firmar/ver el albarán?
 * - personal con permiso de facturación, o el conductor al que está asignado (firma en su dispositivo),
 * - o el cliente con el enlace/QR auténtico **y** el código que recibió en el móvil.
 *   Con el enlace solo (sin código) la respuesta es "codigo": hay que pedir el código.
 */
export async function accesoFirma(albaranId: string, token?: string | null, conTiempoExtra = false): Promise<AccesoFirma> {
  if ((await exigirModulo("facturacion", "ver")).ok) return "ok"
  const u = await getUsuarioActual()
  if (u?.id) {
    const supabase = createAdminClient()
    if (supabase) {
      const { data } = await supabase.from("albaranes").select("responsable_entrega").eq("id", albaranId).maybeSingle()
      if (data?.responsable_entrega && String(data.responsable_entrega) === String(u.id)) return "ok"
    }
  }
  // Cliente: el código del móvil da acceso durante un tiempo limitado aunque el enlace haya caducado
  if (await tieneAccesoCodigo("albaran", albaranId)) return "ok"
  const est = await estadoTokenFirma(albaranId, token, conTiempoExtra ? TTL_FIRMA_MS : 0)
  if (est === "valido") return "codigo"
  return est === "caducado" ? "caducado" : "invalido"
}

export const MSG_CODIGO_FIRMA = "Introduce el código que te hemos enviado al móvil"

export const msgAcceso = (a: AccesoFirma) =>
  a === "codigo" ? MSG_CODIGO_FIRMA : a === "caducado" ? "Enlace de firma caducado" : "Enlace de firma no válido"

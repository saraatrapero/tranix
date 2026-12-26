import { createAdminClient } from "@/lib/supabase/server"
import { IVA_GENERAL, normalizarTipoIva } from "@/lib/iva"

/** IVA del cliente (21 % si no tiene, si no existe o si falta el script 74). */
export async function ivaDeCliente(clienteId?: string | null): Promise<{ tipo: number; motivo: string | null }> {
  if (!clienteId) return { tipo: IVA_GENERAL, motivo: null }
  try {
    const supabase = createAdminClient()
    if (!supabase) return { tipo: IVA_GENERAL, motivo: null }
    const { data, error } = await supabase.from("clientes").select("tipo_iva, motivo_exencion").eq("id", clienteId).maybeSingle()
    if (error || !data) return { tipo: IVA_GENERAL, motivo: null }
    const tipo = normalizarTipoIva((data as any).tipo_iva)
    return { tipo, motivo: tipo === 0 ? (data as any).motivo_exencion || null : null }
  } catch {
    return { tipo: IVA_GENERAL, motivo: null }
  }
}

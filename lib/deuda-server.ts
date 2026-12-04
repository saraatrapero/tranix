import { createAdminClient } from "@/lib/supabase/server"
import { calcularDeuda, type ResumenDeuda } from "@/lib/deuda"

export interface ClienteContacto {
  nombre: string
  email: string | null
  telefono: string | null
}

export type ResumenDeudaConClientes = Omit<ResumenDeuda, "clientes"> & {
  clientes: (ResumenDeuda["clientes"][number] & { cliente: ClienteContacto | null })[]
}

/** Carga facturas en deuda y las agrupa por cliente con sus datos de contacto. */
export async function cargarResumenDeuda(): Promise<ResumenDeudaConClientes> {
  const supabase = createAdminClient()
  if (!supabase) throw new Error("Supabase no configurado")

  const { data: facturas, error } = await supabase
    .from("facturas")
    .select("id, numero_factura, cliente_id, fecha_emision, fecha_vencimiento, total, estado")
    .in("estado", ["pendiente", "vencida"])
  if (error) throw error

  const resumen = calcularDeuda(facturas || [], new Date().toISOString().slice(0, 10))

  const ids = resumen.clientes.map((c) => c.cliente_id).filter(Boolean) as string[]
  const contactos = new Map<string, ClienteContacto>()
  if (ids.length) {
    const { data: clientes } = await supabase.from("clientes").select("id, nombre, email, telefono").in("id", ids)
    for (const c of clientes || []) contactos.set(c.id, { nombre: c.nombre, email: c.email, telefono: c.telefono })
  }

  return {
    ...resumen,
    clientes: resumen.clientes.map((c) => ({ ...c, cliente: c.cliente_id ? contactos.get(c.cliente_id) ?? null : null })),
  }
}

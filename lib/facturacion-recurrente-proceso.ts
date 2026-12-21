import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

/** Procesa las facturas recurrentes pendientes. Uso interno (cron y acción protegida): no es un server action. */
export async function ejecutarProcesoFacturasRecurrentes() {
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const { data, error } = await supabase.rpc("procesar_facturas_recurrentes_pendientes")

    if (error) throw error

    revalidatePath("/facturacion")

    return {
      success: true,
      data: {
        procesadas: data?.[0]?.procesadas || 0,
        errores: data?.[0]?.errores || 0,
      },
    }
  } catch (error: any) {
    console.error("[procesarFacturasRecurrentesPendientes] Error:", error)
    return { success: false, error: error.message }
  }
}

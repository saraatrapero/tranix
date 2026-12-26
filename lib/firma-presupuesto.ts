/**
 * Firma de presupuestos (solo servidor): código del móvil, consentimiento y evidencias.
 * Lo usan firmarPresupuestoPedido y firmarPresupuestoReserva.
 */
import { createAdminClient } from "@/lib/supabase/server"
import { canonico, registrarEventoFirma, sha256 } from "@/lib/firma-evidencias"
import { tieneAccesoCodigo } from "@/lib/firma-codigo"

export type DocPresupuesto = "presupuesto_pedido" | "presupuesto_reserva"

/** Huella SHA-256 del contenido del presupuesto (cabecera, artículos y extras) en el momento de firmar. */
export async function huellaContenidoPresupuesto(doc: DocPresupuesto, id: string): Promise<string | null> {
  try {
    const supabase = createAdminClient()
    if (!supabase) return null
    const esPedido = doc === "presupuesto_pedido"
    const { data: cab } = await supabase.from(esPedido ? "pedidos" : "reservas").select("*").eq("id", id).maybeSingle()
    if (!cab) return null
    const { firma_cliente, fecha_firma, updated_at, estado, ...resto } = cab as any
    const { data: items } = await supabase.from(esPedido ? "items_pedido" : "items_reserva").select("*").eq(esPedido ? "pedido_id" : "reserva_id", id)
    const { data: extras } = await supabase.from(esPedido ? "extras_pedido" : "extras_reserva").select("*").eq(esPedido ? "pedido_id" : "reserva_id", id)
    const limpiar = (l: any[] | null) => (l || []).map(({ created_at, updated_at, ...r }: any) => r).sort((a, b) => String(a.id).localeCompare(String(b.id)))
    return sha256(canonico({ cabecera: resto, items: limpiar(items as any[]), extras: limpiar(extras as any[]) }))
  } catch {
    return null
  }
}

/**
 * Comprueba que se puede firmar (código del móvil verificado, consentimiento, datos) y
 * devuelve la firma lista para guardar.
 */
export async function validarFirmaPresupuesto(
  doc: DocPresupuesto,
  id: string,
  firmaJSON: string,
): Promise<{ ok: true; datos: any } | { ok: false; error: string; necesitaCodigo?: boolean }> {
  if (!(await tieneAccesoCodigo(doc, id))) {
    return { ok: false, necesitaCodigo: true, error: "Introduce primero el código que te hemos enviado al móvil." }
  }
  let datos: any
  try {
    datos = JSON.parse(firmaJSON)
  } catch {
    return { ok: false, error: "Firma no válida" }
  }
  if (!datos || typeof datos.firma !== "string" || !/^data:image\/png;base64,/.test(datos.firma)) return { ok: false, error: "Falta la firma" }
  if (!String(datos.nombre || "").trim() || !String(datos.dni || "").trim()) return { ok: false, error: "Faltan el nombre o el DNI" }
  if (datos.consentimiento !== true) return { ok: false, error: "Debes aceptar el presupuesto para firmarlo" }
  return { ok: true, datos }
}

/** Anota en la cronología el consentimiento, la firma (con sus huellas) y el cierre del expediente. */
export async function registrarFirmaPresupuesto(doc: DocPresupuesto, id: string, datos: any, contenidoSha256: string | null) {
  const firmante = String(datos.nombre || "").slice(0, 120) || "cliente"
  await registrarEventoFirma(id, "consentimiento_aceptado", firmante, { texto: "He leído y acepto el presupuesto" }, doc)
  await registrarEventoFirma(
    id,
    "firma_registrada",
    firmante,
    { dni: String(datos.dni || "").slice(0, 30), firma_sha256: sha256(datos.firma), contenido_sha256: contenidoSha256, metodo: "firma manuscrita + código por WhatsApp" },
    doc,
  )
  await registrarEventoFirma(id, "expediente_completado", "sistema", null, doc)
}

/**
 * PDF del informe de evidencias de la firma de un presupuesto (pedido o reserva).
 * Si el pedido viene de una reserva firmada, usa la cronología de la reserva.
 */
export async function informeFirmaPresupuesto(doc: DocPresupuesto, id: string): Promise<{ status: number; error?: string; bytes?: Uint8Array; nombre?: string }> {
  const { leerEventosFirma } = await import("@/lib/firma-evidencias")
  const { construirInformeFirma } = await import("@/lib/firma-informe")
  const { getConfiguracionEmpresa } = await import("@/app/actions/configuracion-empresa-actions")
  const supabase = createAdminClient()
  if (!supabase) return { status: 500, error: "Base de datos no disponible" }
  const esPedido = doc === "presupuesto_pedido"
  const { data: reg } = await supabase.from(esPedido ? "pedidos" : "reservas").select("*").eq("id", id).maybeSingle()
  if (!reg) return { status: 404, error: "No encontrado" }
  if (!(reg as any).firma_cliente) return { status: 409, error: "Este presupuesto todavía no está firmado" }

  let firma: any = {}
  try {
    firma = JSON.parse((reg as any).firma_cliente)
  } catch {
    /* firma sin formato */
  }
  firma.timestamp = firma.timestamp || (reg as any).fecha_firma || firma.fecha

  let eventos = await leerEventosFirma(id, doc)
  let docEventos: DocPresupuesto = doc
  let idEventos = id
  if (eventos.length === 0 && esPedido && (reg as any).reserva_origen_id) {
    idEventos = (reg as any).reserva_origen_id
    docEventos = "presupuesto_reserva"
    eventos = await leerEventosFirma(idEventos, docEventos)
  }
  const { data: emp } = await getConfiguracionEmpresa().catch(() => ({ data: null as any }))
  const empresa = (emp as any)?.nombre || (emp as any)?.nombre_empresa || "Tranix"
  const cliente = (reg as any).cliente_nombre || (reg as any).cliente_empresa || "-"
  const numero = (reg as any).numero_pedido || (reg as any).numero_reserva || id.slice(0, 8)
  const total = Number((reg as any).total || 0).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const bytes = await construirInformeFirma({
    albaranId: idEventos,
    albaran: { created_at: (reg as any).created_at },
    firma,
    eventos,
    empresa,
    cliente,
    textos: {
      asunto: `Presupuesto ${numero} - ${cliente}`,
      referencia: `${esPedido ? "Pedido" : "Reserva"} ${numero}${docEventos !== doc ? " (firmado como reserva)" : ""}`,
      documento: `Presupuesto ${numero} - ${(reg as any).fecha_inicio || "-"} a ${(reg as any).fecha_fin || "-"} - total ${total} EUR (IVA incl.)`,
      pie: `presupuesto ${numero}`,
      modalidad: "firma remota mediante enlace + codigo de un solo uso enviado al movil",
    },
  })
  return { status: 200, bytes, nombre: `informe-firma-presupuesto-${numero}.pdf` }
}

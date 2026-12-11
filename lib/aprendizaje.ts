/**
 * "Aprendizaje" del asistente a partir de los datos reales del negocio (sin entrenar modelos):
 * qué artículos se alquilan juntos, qué se alquila más y qué requiere atención.
 * Todo se calcula desde items_pedido / items_reserva / reservas / pedidos y se cachea unos minutos.
 */

type Cliente = any

interface Cache<T> {
  t: number
  v: T
}
const TTL = 10 * 60 * 1000
let cacheCombos: Cache<{ lineas: string[]; top: string[] }> | null = null

async function cargarItems(sb: Cliente, tabla: "items_pedido" | "items_reserva", col: "pedido_id" | "reserva_id") {
  const { data, error } = await sb.from(tabla).select(`${col}, articulo_id, articulo_nombre, cantidad`).order("created_at", { ascending: false }).limit(3000)
  if (error || !Array.isArray(data)) return []
  return data as any[]
}

/** Parejas de artículos que se alquilan juntos con más frecuencia + ranking de más alquilados */
export async function combinacionesHabituales(sb: Cliente): Promise<{ lineas: string[]; top: string[] }> {
  if (cacheCombos && Date.now() - cacheCombos.t < TTL) return cacheCombos.v
  const vacio = { lineas: [], top: [] }
  try {
    const [p, r] = await Promise.all([cargarItems(sb, "items_pedido", "pedido_id"), cargarItems(sb, "items_reserva", "reserva_id")])
    const docs = new Map<string, Set<string>>()
    const nombres = new Map<string, string>()
    const uso = new Map<string, number>()
    for (const [lista, col] of [[p, "pedido_id"], [r, "reserva_id"]] as const) {
      for (const it of lista) {
        if (!it.articulo_id || !it[col]) continue
        const id = String(it.articulo_id)
        const doc = `${col}:${it[col]}`
        if (!docs.has(doc)) docs.set(doc, new Set())
        docs.get(doc)!.add(id)
        if (it.articulo_nombre) nombres.set(id, String(it.articulo_nombre))
        uso.set(id, (uso.get(id) || 0) + Number(it.cantidad || 1))
      }
    }
    const pares = new Map<string, number>()
    for (const set of docs.values()) {
      const ids = [...set].slice(0, 25)
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          const k = ids[i] < ids[j] ? `${ids[i]}|${ids[j]}` : `${ids[j]}|${ids[i]}`
          pares.set(k, (pares.get(k) || 0) + 1)
        }
    }
    const nom = (id: string) => nombres.get(id) || id
    const lineas = [...pares.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([k, n]) => {
        const [a, b] = k.split("|")
        return `${nom(a)} + ${nom(b)} (${n} veces juntos)`
      })
    const top = [...uso.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id, n]) => `${nom(id)} (${n} uds. alquiladas)`)
    const v = { lineas, top }
    cacheCombos = { t: Date.now(), v }
    return v
  } catch {
    return vacio
  }
}

export interface Sugerencia {
  texto: string
  ruta: string
  modulo: string
}

/** Cosas que requieren atención, calculadas sin IA a partir de datos reales */
export async function sugerenciasDelNegocio(sb: Cliente): Promise<Sugerencia[]> {
  const out: Sugerencia[] = []
  const hoy = new Date()
  const iso = (d: Date) => d.toISOString()
  const dias = (n: number) => new Date(hoy.getTime() + n * 86400000)

  try {
    const { data } = await sb.from("reservas").select("id, estado, created_at").eq("estado", "pendiente").lt("created_at", iso(dias(-3))).limit(200)
    if (data?.length) out.push({ texto: `Tienes ${data.length} reserva(s) pendiente(s) de confirmar desde hace más de 3 días. Conviene hacerles seguimiento.`, ruta: "/reservas", modulo: "reservas" })
  } catch {}
  try {
    const { data } = await sb.from("pedidos").select("id, estado, fecha_entrega").eq("estado", "pendiente").gte("fecha_entrega", iso(hoy)).lte("fecha_entrega", iso(dias(3))).limit(200)
    if (data?.length) out.push({ texto: `${data.length} pedido(s) con entrega en los próximos 3 días siguen sin confirmar.`, ruta: "/pedidos", modulo: "pedidos" })
  } catch {}
  try {
    const { count } = await sb.from("articulos").select("*", { count: "exact", head: true }).eq("activo", true).eq("stock_disponible", 0)
    if (count) out.push({ texto: `${count} artículo(s) activos figuran con stock disponible 0. Revisa si están alquilados o es un error de inventario.`, ruta: "/articulos", modulo: "articulos" })
  } catch {}
  try {
    const c = await combinacionesHabituales(sb)
    if (c.top.length) out.push({ texto: `Lo más alquilado: ${c.top.slice(0, 3).join("; ")}. Asegúrate de tener stock y mantenimiento al día.`, ruta: "/informes", modulo: "informes" })
  } catch {}
  return out
}

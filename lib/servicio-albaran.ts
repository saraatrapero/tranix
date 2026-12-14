/** Qué servicio es realmente un albarán. Los extras (limpieza, montaje, transportes...) se guardan como
 *  subalbaranes con tipo "entrega"/"recogida"; el servicio real está en tipo_servicio y en las observaciones. */
export type ClaveServicio = "entrega" | "recogida" | "limpieza" | "montaje" | "desmontaje" | "transporte_ida" | "transporte_vuelta" | "personal" | "seguro" | "otro"

export interface InfoServicio {
  clave: ClaveServicio
  etiqueta: string
  emoji: string
  /** Ej. "Limpieza #2" */
  detalle: string
  esExtra: boolean
  className: string
}

const BASE: Record<ClaveServicio, { etiqueta: string; emoji: string; className: string }> = {
  entrega: { etiqueta: "Entrega", emoji: "📦", className: "bg-green-100 text-green-800 border-green-300" },
  recogida: { etiqueta: "Recogida / retirada", emoji: "🔄", className: "bg-orange-100 text-orange-800 border-orange-300" },
  limpieza: { etiqueta: "Limpieza", emoji: "🧹", className: "bg-purple-100 text-purple-800 border-purple-300" },
  montaje: { etiqueta: "Montaje", emoji: "🔧", className: "bg-sky-100 text-sky-800 border-sky-300" },
  desmontaje: { etiqueta: "Desmontaje", emoji: "🛠️", className: "bg-amber-100 text-amber-800 border-amber-300" },
  transporte_ida: { etiqueta: "Transporte de ida", emoji: "🚚", className: "bg-teal-100 text-teal-800 border-teal-300" },
  transporte_vuelta: { etiqueta: "Transporte de vuelta", emoji: "🚛", className: "bg-teal-100 text-teal-800 border-teal-300" },
  personal: { etiqueta: "Personal adicional", emoji: "👷", className: "bg-slate-100 text-slate-800 border-slate-300" },
  seguro: { etiqueta: "Seguro", emoji: "🛡️", className: "bg-slate-100 text-slate-800 border-slate-300" },
  otro: { etiqueta: "Servicio", emoji: "📄", className: "bg-gray-100 text-gray-800 border-gray-300" },
}

const quitarAcentos = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")

export function infoServicio(a: any): InfoServicio {
  const ts = quitarAcentos(String(a?.tipo_servicio || "")).replace(/\s+/g, "_")
  const obs = quitarAcentos(String(a?.observaciones || ""))
  const num = String(a?.numero_albaran || "")
  const tipo = quitarAcentos(String(a?.tipo || "entrega"))
  const esSub = a?.es_subalbaran === true || !!a?.albaran_padre_id || /-S\d+$/i.test(num)

  let clave: ClaveServicio | null = null
  if (ts in BASE && ts !== "otro") clave = ts as ClaveServicio
  else if (ts.includes("limpieza")) clave = "limpieza"
  else if (tipo === "limpieza" || /-L\d+$/i.test(num) || a?.numero_limpieza) clave = "limpieza"
  else if (esSub) {
    if (obs.includes("limpieza")) clave = "limpieza"
    else if (obs.includes("desmontaje")) clave = "desmontaje"
    else if (obs.includes("montaje")) clave = "montaje"
    else if (obs.includes("transporte de vuelta")) clave = "transporte_vuelta"
    else if (obs.includes("transporte de ida") || obs.includes("transporte")) clave = "transporte_ida"
    else if (obs.includes("personal")) clave = "personal"
    else if (obs.includes("seguro")) clave = "seguro"
    else clave = "otro"
  }
  if (!clave) clave = tipo === "recogida" ? "recogida" : "entrega"

  const b = BASE[clave]
  const n = a?.numero_limpieza || num.match(/-L(\d+)$/i)?.[1] || obs.match(/limpieza\s*#?\s*(\d+)/)?.[1]
  const detalle = clave === "limpieza" && n ? `Limpieza #${n}` : clave === "otro" && a?.observaciones ? String(a.observaciones) : b.etiqueta
  return { clave, ...b, detalle, esExtra: clave !== "entrega" && clave !== "recogida" }
}

/**
 * Registro de errores del servidor (solo servidor): además de escribirlos en el registro
 * de Vercel, los guarda en la tabla errores_app para verlos en Administración → Seguridad.
 * Nunca lanza: si falla el guardado, se ignora.
 */
import { createAdminClient } from "@/lib/supabase/server"

const CLAVE_SECRETA = /pass|hash|token|secret|clave|api_?key|authorization|cookie|firma/i
const recientes = new Map<string, number>()

function aTexto(v: unknown): string {
  if (v instanceof Error) return v.message
  if (typeof v === "string") return v
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

/** Quita valores con pinta de secreto antes de guardar el detalle. */
function limpiar(v: unknown, prof = 0): unknown {
  if (prof > 3 || v === null || v === undefined) return v ?? null
  if (v instanceof Error) return { nombre: v.name, mensaje: v.message, pila: (v.stack || "").split("\n").slice(0, 6).join("\n"), codigo: (v as any).code }
  if (typeof v === "string") return v.length > 500 ? v.slice(0, 500) + "…" : v
  if (typeof v !== "object") return v
  if (Array.isArray(v)) return v.slice(0, 10).map((x) => limpiar(x, prof + 1))
  const out: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 20)) out[k] = CLAVE_SECRETA.test(k) ? "(oculto)" : limpiar(x, prof + 1)
  return out
}

/** Sustituto de console.error en el servidor: registra en Vercel y guarda en errores_app. */
export function registrarErrorServidor(...args: unknown[]): void {
  console.error(...args)
  try {
    const textos = args.map(aTexto)
    const origen = typeof args[0] === "string" && /^\[.+\]/.test(args[0]) ? (args[0].match(/^\[([^\]]+)\]/)?.[1] ?? null) : null
    const mensaje = textos.join(" ").slice(0, 1000)
    // El mismo error repetido en 10 minutos solo se guarda una vez por instancia
    const ahora = Date.now()
    const clave = mensaje.slice(0, 200)
    if ((recientes.get(clave) ?? 0) > ahora - 10 * 60 * 1000) return
    recientes.set(clave, ahora)
    if (recientes.size > 500) recientes.clear()

    const supabase = createAdminClient()
    if (!supabase) return
    void Promise.resolve(
      supabase.from("errores_app").insert({ origen, mensaje, detalle: limpiar(args.length > 1 ? args.slice(1) : args[0]) as any }),
    ).catch(() => {})
  } catch {
    /* nunca romper la operación */
  }
}

/**
 * Registro de actividad (solo servidor).
 *  - registrarActividad(): accesos y eventos sueltos.
 *  - instrumentarCliente(): envuelve el cliente admin de Supabase para registrar automáticamente
 *    cada insert/update/upsert/delete con quién, cuándo, tabla, registro y campos tocados.
 * Registrar NUNCA rompe la operación original: cualquier fallo se ignora.
 */
import { cookies, headers } from "next/headers"
import { verifySession } from "@/lib/session"

export type TipoActividad = "login" | "login_fallido" | "logout" | "crear" | "editar" | "eliminar"

export interface EventoActividad {
  tipo: TipoActividad
  usuario_id?: string | null
  username?: string | null
  usuario_nombre?: string | null
  roles?: string[] | null
  tabla?: string | null
  registro_id?: string | null
  resumen?: string | null
  cambios?: unknown
}

/** Tablas que no se registran (ruido o la propia tabla de registro). */
const TABLAS_IGNORADAS = new Set(["registro_actividad", "firma_eventos", "rate_limits", "sesiones", "errores_app"])
const CLAVE_SECRETA = /pass|hash|token|secret|clave|api_?key/i
const ESPERA_MAX_MS = 1500

function recortar(v: unknown): unknown {
  if (v === null || v === undefined) return v
  if (typeof v === "string") return v.length > 300 ? v.slice(0, 300) + "…" : v
  if (typeof v === "number" || typeof v === "boolean") return v
  try {
    const s = JSON.stringify(v)
    return s.length > 300 ? s.slice(0, 300) + "…" : v
  } catch {
    return String(v).slice(0, 300)
  }
}

function limpiarCambios(obj: unknown): Record<string, unknown> | null {
  if (!obj || typeof obj !== "object") return null
  const fila = Array.isArray(obj) ? obj[0] : obj
  if (!fila || typeof fila !== "object") return null
  const salida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(fila as Record<string, unknown>).slice(0, 25)) {
    salida[k] = CLAVE_SECRETA.test(k) ? "(oculto)" : recortar(v)
  }
  return salida
}

async function contexto(): Promise<{ ip: string | null; ua: string | null; sesion: any | null }> {
  let ip: string | null = null
  let ua: string | null = null
  let sesion: any = null
  try {
    const h = await headers()
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null
    ua = (h.get("user-agent") || "").slice(0, 300) || null
  } catch {
    /* fuera de una petición (p. ej. script) */
  }
  try {
    const c = await cookies()
    sesion = await verifySession(c.get("user_session")?.value)
  } catch {
    /* sin sesión */
  }
  return { ip, ua, sesion }
}

async function insertar(raw: any, evento: EventoActividad) {
  try {
    const { ip, ua, sesion } = await contexto()
    const nombreSesion = sesion ? [sesion.nombre, sesion.apellidos].filter(Boolean).join(" ").trim() : ""
    const fila = {
      tipo: evento.tipo,
      usuario_id: evento.usuario_id ?? sesion?.userId ?? null,
      username: evento.username ?? sesion?.username ?? null,
      usuario_nombre: evento.usuario_nombre ?? (nombreSesion || null),
      roles: evento.roles ?? sesion?.roles ?? null,
      tabla: evento.tabla ?? null,
      registro_id: evento.registro_id ?? null,
      resumen: evento.resumen ?? null,
      cambios: evento.cambios ?? null,
      ip,
      user_agent: ua,
    }
    const op = raw.from("registro_actividad").insert(fila)
    await Promise.race([op, new Promise((r) => setTimeout(r, ESPERA_MAX_MS))])
  } catch {
    /* nunca romper la operación original */
  }
}

let rawGlobal: any = null

/** Registra un evento suelto (login, logout...). */
export async function registrarActividad(evento: EventoActividad) {
  if (!rawGlobal) return
  await insertar(rawGlobal, evento)
}

interface CtxMutacion {
  tabla: string
  op: "insert" | "update" | "upsert" | "delete"
  payload: unknown
  filtros: Record<string, unknown>
}

async function registrarMutacion(raw: any, ctx: CtxMutacion, resultado: any) {
  if (!resultado || resultado.error) return
  const tipo: TipoActividad = ctx.op === "insert" ? "crear" : ctx.op === "delete" ? "eliminar" : "editar"
  const filas = Array.isArray(ctx.payload) ? ctx.payload.length : 1
  let registroId: string | null = null
  const f = ctx.filtros.id
  if (f !== undefined && f !== null) registroId = String(f)
  else if (resultado.data) {
    const d = Array.isArray(resultado.data) ? resultado.data : [resultado.data]
    const ids = d.map((x: any) => x?.id).filter(Boolean).slice(0, 5)
    if (ids.length) registroId = ids.join(", ")
  } else if (ctx.payload && !Array.isArray(ctx.payload) && (ctx.payload as any).id) registroId = String((ctx.payload as any).id)

  const verbo = tipo === "crear" ? "Creó" : tipo === "eliminar" ? "Eliminó" : "Editó"
  const cambios: Record<string, unknown> = {}
  const campos = ctx.op === "delete" ? null : limpiarCambios(ctx.payload)
  if (campos) cambios.campos = campos
  if (Object.keys(ctx.filtros).length) cambios.filtros = limpiarCambios(ctx.filtros)
  if (filas > 1) cambios.filas = filas

  await insertar(raw, {
    tipo,
    tabla: ctx.tabla,
    registro_id: registroId,
    resumen: `${verbo} ${filas > 1 ? `${filas} filas` : "un registro"} en ${ctx.tabla}`,
    cambios: Object.keys(cambios).length ? cambios : null,
  })
}

function envolverConstructor(raw: any, builder: any, ctx: CtxMutacion): any {
  const proxy: any = new Proxy(builder, {
    get(target, prop) {
      if (prop === "then") {
        return (ok?: any, ko?: any) =>
          target
            .then(async (resultado: any) => {
              try {
                await registrarMutacion(raw, ctx, resultado)
              } catch {
                /* ignorar */
              }
              return resultado
            })
            .then(ok, ko)
      }
      const valor = Reflect.get(target, prop)
      if (typeof valor !== "function") return valor
      return (...args: any[]) => {
        if ((prop === "eq" || prop === "in") && typeof args[0] === "string") ctx.filtros[args[0]] = args[1]
        const r = valor.apply(target, args)
        return r === target ? proxy : r
      }
    },
  })
  return proxy
}

/** Envuelve el cliente admin: from(tabla).insert/update/upsert/delete quedan registrados. */
export function instrumentarCliente<T extends object>(raw: T): T {
  rawGlobal = raw
  return new Proxy(raw, {
    get(target, prop) {
      const valor = Reflect.get(target, prop)
      if (prop !== "from" || typeof valor !== "function") return typeof valor === "function" ? valor.bind(target) : valor
      return (tabla: string) => {
        const qb = valor.call(target, tabla)
        if (TABLAS_IGNORADAS.has(tabla)) return qb
        return new Proxy(qb, {
          get(t, p) {
            const m = Reflect.get(t, p)
            if (typeof m !== "function") return m
            if (p === "insert" || p === "update" || p === "upsert" || p === "delete") {
              return (...args: any[]) => {
                const b = m.apply(t, args)
                return envolverConstructor(raw, b, {
                  tabla,
                  op: p as CtxMutacion["op"],
                  payload: p === "delete" ? null : args[0],
                  filtros: {},
                })
              }
            }
            return m.bind(t)
          },
        })
      }
    },
  })
}

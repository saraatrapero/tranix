// Sesión firmada con HMAC-SHA256 (Web Crypto: válido en middleware Edge y en Node).
// Formato de la cookie: base64url(JSON).firma

function getSecret(): string {
  const env = process.env
  const s = env["SESSION_SECRET"] || env["SUPABASE_SERVICE_ROLE_KEY"]
  if (s) return s
  if (env["NODE_ENV"] === "production") {
    throw new Error("Falta SESSION_SECRET (o SUPABASE_SERVICE_ROLE_KEY) para firmar sesiones")
  }
  return "dev-only-insecure-secret"
}

const enc = new TextEncoder()

function toB64Url(bytes: Uint8Array): string {
  let bin = ""
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromB64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(str.length / 4) * 4, "=")
  const bin = atob(b64)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function hmacKey(usage: "sign" | "verify") {
  return crypto.subtle.importKey("raw", enc.encode(getSecret()), { name: "HMAC", hash: "SHA-256" }, false, [usage])
}

export async function signSession(data: Record<string, unknown>): Promise<string> {
  const payload = toB64Url(enc.encode(JSON.stringify(data)))
  const sig = await crypto.subtle.sign("HMAC", await hmacKey("sign"), enc.encode(payload))
  return `${payload}.${toB64Url(new Uint8Array(sig))}`
}

/** Devuelve los datos si la firma es válida; si no, null. */
export async function verifySession<T = any>(value: string | undefined | null): Promise<T | null> {
  if (!value) return null
  const [payload, sig] = value.split(".")
  if (!payload || !sig) return null
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey("verify"), fromB64Url(sig), enc.encode(payload))
    if (!ok) return null
    return JSON.parse(new TextDecoder().decode(fromB64Url(payload))) as T
  } catch {
    return null
  }
}

/** Duración de un enlace/QR de firma de albarán. */
export const TTL_FIRMA_MS = 10 * 60 * 1000

/** Token de enlace de firma: `caducidad.firma` (HMAC del id y la caducidad). Dura 10 minutos. */
export async function tokenFirmaAlbaran(albaranId: string, ttlMs: number = TTL_FIRMA_MS): Promise<string> {
  const exp = Date.now() + ttlMs
  const sig = await crypto.subtle.sign("HMAC", await hmacKey("sign"), enc.encode(`firma-albaran:${albaranId}:${exp}`))
  return `${exp.toString(36)}.${toB64Url(new Uint8Array(sig))}`
}

export type EstadoTokenFirma = "valido" | "caducado" | "invalido"

/** Comprueba un token de firma. `graciaMs` amplía la caducidad (para terminar una firma ya empezada). */
export async function estadoTokenFirma(albaranId: string, token?: string | null, graciaMs = 0): Promise<EstadoTokenFirma> {
  if (!token) return "invalido"
  const [e, s] = token.split(".")
  // Enlaces antiguos (sin caducidad): ya no sirven, se tratan como caducados
  if (!s) return /^[A-Za-z0-9_-]{43}$/.test(token) ? "caducado" : "invalido"
  const exp = parseInt(e, 36)
  if (!Number.isFinite(exp)) return "invalido"
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey("verify"), fromB64Url(s), enc.encode(`firma-albaran:${albaranId}:${exp}`))
    if (!ok) return "invalido"
  } catch {
    return "invalido"
  }
  return Date.now() <= exp + graciaMs ? "valido" : "caducado"
}

export async function verificarTokenFirma(albaranId: string, token?: string | null, graciaMs = 0): Promise<boolean> {
  return (await estadoTokenFirma(albaranId, token, graciaMs)) === "valido"
}

/** Duración del enlace de seguimiento para el cliente. */
export const TTL_SEGUIMIENTO_MS = 24 * 60 * 60 * 1000

/** Token del enlace público de seguimiento de un envío: `caducidad.firma` (HMAC independiente del de firma). */
export async function tokenSeguimientoEnvio(albaranId: string, ttlMs: number = TTL_SEGUIMIENTO_MS): Promise<string> {
  const exp = Date.now() + ttlMs
  const sig = await crypto.subtle.sign("HMAC", await hmacKey("sign"), enc.encode(`seguimiento-envio:${albaranId}:${exp}`))
  return `${exp.toString(36)}.${toB64Url(new Uint8Array(sig))}`
}

export async function estadoTokenSeguimiento(albaranId: string, token?: string | null): Promise<EstadoTokenFirma> {
  if (!token) return "invalido"
  const [e, s] = token.split(".")
  if (!s) return "invalido"
  const exp = parseInt(e, 36)
  if (!Number.isFinite(exp)) return "invalido"
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey("verify"), fromB64Url(s), enc.encode(`seguimiento-envio:${albaranId}:${exp}`))
    if (!ok) return "invalido"
  } catch {
    return "invalido"
  }
  return Date.now() <= exp ? "valido" : "caducado"
}

/**
 * Sesión firmada (HMAC-SHA256) para la cookie `user_session`.
 *
 * Formato: base64url(JSON payload) + "." + base64url(HMAC)
 * Usa Web Crypto, así que funciona tanto en el middleware (Edge) como en Node.
 *
 * Requiere la variable de entorno SESSION_SECRET (mínimo 32 caracteres).
 * Genera una con: openssl rand -base64 48
 */

export const SESSION_COOKIE = "user_session"
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 7 días

export interface SessionPayload {
  userId: string
  username?: string
  email?: string
  nombre?: string
  apellidos?: string
  telefono?: string
  roles: string[]
  permisos?: Record<string, any>
  timestamp: number
  [key: string]: unknown
}

const encoder = new TextEncoder()

function getSecret(): string {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET no está configurada (mínimo 32 caracteres)")
  }
  return secret
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = ""
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/")
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4)
  const bin = atob(padded)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function hmacKey(usage: KeyUsage): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(getSecret()), { name: "HMAC", hash: "SHA-256" }, false, [usage])
}

/** Firma el payload y devuelve el valor para la cookie. */
export async function signSession(payload: SessionPayload): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)))
  const sig = await crypto.subtle.sign("HMAC", await hmacKey("sign"), encoder.encode(body))
  return `${body}.${toBase64Url(new Uint8Array(sig))}`
}

/**
 * Verifica firma y caducidad. Devuelve null si la cookie no es válida,
 * está manipulada, ha caducado o falta SESSION_SECRET (falla cerrado).
 */
export async function verifySession(value: string | undefined | null): Promise<SessionPayload | null> {
  if (!value) return null
  const [body, sig] = value.split(".")
  if (!body || !sig) return null

  try {
    // crypto.subtle.verify compara en tiempo constante
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey("verify"),
      fromBase64Url(sig),
      encoder.encode(body),
    )
    if (!ok) return null

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload
    if (!payload.userId || typeof payload.timestamp !== "number") return null
    if (Date.now() - payload.timestamp > SESSION_MAX_AGE_SECONDS * 1000) return null
    return payload
  } catch {
    return null
  }
}

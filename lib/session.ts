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

/** Token de enlace de firma de un albarán: HMAC del id (determinista; cambia si cambia SESSION_SECRET). */
export async function tokenFirmaAlbaran(albaranId: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey("sign"), enc.encode(`firma-albaran:${albaranId}`))
  return toB64Url(new Uint8Array(sig))
}

export async function verificarTokenFirma(albaranId: string, token?: string | null): Promise<boolean> {
  if (!token) return false
  try {
    return await crypto.subtle.verify("HMAC", await hmacKey("verify"), fromB64Url(token), enc.encode(`firma-albaran:${albaranId}`))
  } catch {
    return false
  }
}

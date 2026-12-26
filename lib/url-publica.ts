import type { NextRequest } from "next/server"

/**
 * Dirección pública de la app para enlaces que se abren fuera (QR de firma, correos).
 * Usa NEXT_PUBLIC_APP_URL o NEXT_PUBLIC_SITE_URL si están configuradas y no apuntan a localhost;
 * si no, la dirección con la que se ha pedido la página (p. ej. https://tranix-rho.vercel.app).
 */
export function urlPublica(req?: NextRequest | Request | null): string {
  const limpia = (u?: string | null) => (u || "").trim().replace(/\/+$/, "")
  for (const v of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
    const u = limpia(v)
    if (/^https?:\/\//.test(u) && !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(u)) return u
  }
  if (req) {
    try {
      const h = req.headers
      const host = h.get("x-forwarded-host") || h.get("host")
      const proto = h.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")
      if (host) return `${proto}://${host}`
      return new URL(req.url).origin
    } catch {
      /* sin petición válida */
    }
  }
  const vercel = limpia(process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL)
  if (vercel) return vercel.startsWith("http") ? vercel : `https://${vercel}`
  return "http://localhost:3000"
}

import { timingSafeEqual } from "crypto"

/**
 * Verifica que una petición de cron lleva el secreto correcto.
 *
 * - Falla CERRADO: si CRON_SECRET no está definido, rechaza siempre
 *   (antes `Bearer undefined` podía colarse).
 * - No confía en cabeceras falsificables como `x-vercel-cron`.
 *   Vercel Cron envía `Authorization: Bearer <CRON_SECRET>` automáticamente
 *   cuando CRON_SECRET está definido en las variables de entorno del proyecto.
 */
export function isValidCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false

  const header = request.headers.get("authorization") || ""
  const expected = `Bearer ${secret}`

  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

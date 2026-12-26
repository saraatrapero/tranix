/**
 * Errores no controlados del servidor (páginas, rutas API y acciones): se guardan en
 * errores_app además de en el registro de Vercel.
 */
export async function onRequestError(err: unknown, request: { path: string; method: string }, context: { routerKind: string; routeType: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  try {
    const { registrarErrorServidor } = await import("@/lib/errores-servidor")
    registrarErrorServidor(`[${context.routeType}] ${request.method} ${request.path.split("?")[0]}`, err)
  } catch {
    /* sin registro */
  }
}

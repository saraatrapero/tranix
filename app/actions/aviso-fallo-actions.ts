"use server"

import { getUsuarioActual } from "@/lib/auth-helpers"
import { REPO_AVISOS, prepararFallo, tituloFallo, type Fallo } from "@/lib/aviso-fallo"

/**
 * Crea el aviso en GitHub para el agente programador. Solo administradores:
 * el agente trabaja sobre lo que escribe Sara, y estos avisos salen en su nombre.
 * GITHUB_AVISOS_TOKEN: token de un solo repositorio con permiso «Issues: read and write».
 */
export async function enviarFalloAlProgramador(fallo: Fallo): Promise<{ success: boolean; url?: string; error?: string }> {
  const u = await getUsuarioActual()
  if (!u?.activo || !u.roles?.includes("admin")) return { success: false, error: "Solo los administradores pueden avisar al programador" }
  const token = process.env.GITHUB_AVISOS_TOKEN?.trim()
  if (!token) return { success: false, error: "El envío directo no está configurado" }

  const f = prepararFallo({ pantalla: String(fallo?.pantalla || "/"), pasos: String(fallo?.pasos || ""), resultado: String(fallo?.resultado || "") })
  if (!f.pasos && !f.resultado) return { success: false, error: "Falta explicar qué ha pasado" }
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO_AVISOS}/issues`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: JSON.stringify({
        title: tituloFallo(f),
        labels: ["fallo"],
        body: `### Pantalla\n\n${f.pantalla}\n\n### Qué has hecho\n\n${f.pasos}\n\n### Qué ha pasado y qué esperabas\n\n${f.resultado}`,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!r.ok) {
      console.error("[enviarFalloAlProgramador] GitHub respondió", r.status)
      return { success: false, error: "GitHub no ha aceptado el aviso" }
    }
    return { success: true, url: (await r.json()).html_url }
  } catch (e) {
    console.error("[enviarFalloAlProgramador]", e instanceof Error ? e.name : "error")
    return { success: false, error: "No se ha podido enviar" }
  }
}

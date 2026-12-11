"use server"

import { getUsuarioActual } from "@/lib/auth-helpers"
import { generarVozPCM, IAError } from "@/lib/ai"

const usos = new Map<string, number[]>()
function permitido(id: string): boolean {
  const ahora = Date.now()
  const lista = (usos.get(id) || []).filter((t) => ahora - t < 60000)
  if (lista.length >= 10) return false
  lista.push(ahora)
  usos.set(id, lista)
  return true
}

function aWav(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44)
  h.write("RIFF", 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write("WAVEfmt ", 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20) // PCM
  h.writeUInt16LE(1, 22) // mono
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write("data", 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

/** Convierte la respuesta del bot en audio WAV (base64) para reproducirlo en el navegador. */
export async function sintetizarVoz(texto: string): Promise<{ success: boolean; wavBase64?: string; error?: string }> {
  const u = await getUsuarioActual()
  if (!u || !u.activo) return { success: false, error: "Inicia sesión" }
  if (!permitido(String(u.id))) return { success: false, error: "Demasiadas peticiones de voz" }
  const limpio = String(texto || "").replace(/\s+/g, " ").trim().slice(0, 700)
  if (!limpio) return { success: false, error: "Sin texto" }
  try {
    const { pcm, sampleRate } = await generarVozPCM(limpio)
    return { success: true, wavBase64: aWav(pcm, sampleRate).toString("base64") }
  } catch (e) {
    return { success: false, error: e instanceof IAError ? e.message : "No se pudo generar la voz" }
  }
}

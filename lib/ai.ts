/**
 * Cliente mínimo de Gemini (sin dependencias) para los agentes de la app.
 * Variables: GEMINI_API_KEY (obligatoria), AI_MODEL (opcional, por defecto gemini-3.5-flash-lite).
 * Solo se usa desde el servidor.
 */

export class IAError extends Error {}

const REINTENTABLES = new Set([429, 500, 502, 503, 504])

async function fetchConReintentos(url: string, init: RequestInit, esperas = [1200, 3000]): Promise<Response> {
  let res = await fetch(url, init)
  for (const ms of esperas) {
    if (!REINTENTABLES.has(res.status)) return res
    await new Promise((r) => setTimeout(r, ms))
    res = await fetch(url, init)
  }
  return res
}


export function iaConfigurada(): boolean {
  return !!process.env.GEMINI_API_KEY
}

export async function generarJSON<T = unknown>(opts: {
  system: string
  prompt: string
  temperature?: number
  timeoutMs?: number
  /** Archivo adjunto (PDF o imagen) que la IA debe leer */
  archivo?: { mimeType: string; base64: string }
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new IAError("Falta la variable GEMINI_API_KEY en la app")
  const modelos = [process.env.AI_MODEL || "gemini-3.5-flash-lite", process.env.AI_MODEL_FALLBACK || "gemini-3.5-flash"]

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 45000)
  try {
    let ultimoError = "La IA no respondió"
    for (const model of modelos) {
      const res = await fetchConReintentos(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: opts.system }] },
            contents: [
              {
                role: "user",
                parts: [
                  ...(opts.archivo ? [{ inlineData: { mimeType: opts.archivo.mimeType, data: opts.archivo.base64 } }] : []),
                  { text: opts.prompt },
                ],
              },
            ],
            generationConfig: { responseMimeType: "application/json", temperature: opts.temperature ?? 0.2 },
          }),
          signal: ctrl.signal,
        },
      )
      if (!res.ok) {
        ultimoError =
          res.status === 503 || res.status === 429
            ? "La IA de Google está saturada ahora mismo. Inténtalo de nuevo en un minuto."
            : `La IA respondió ${res.status}: ${(await res.text()).slice(0, 200)}`
        // Si el modelo está saturado o ya no existe, probamos el siguiente
        if (REINTENTABLES.has(res.status) || res.status === 404) continue
        throw new IAError(ultimoError)
      }
      const json = await res.json()
      const texto: string | undefined = json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("")
      if (!texto) throw new IAError("La IA no devolvió contenido")
      try {
        return JSON.parse(texto.replace(/^```json\s*|\s*```$/g, "")) as T
      } catch {
        throw new IAError("La IA devolvió un formato no válido")
      }
    }
    throw new IAError(ultimoError)
  } catch (e: any) {
    if (e?.name === "AbortError") throw new IAError("La IA tardó demasiado en responder")
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Texto a voz con Gemini TTS. Devuelve audio PCM 16-bit mono (24 kHz por defecto).
 * Variables: TTS_MODEL (por defecto gemini-3.1-flash-tts-preview), TTS_VOICE (por defecto Kore).
 */
export async function generarVozPCM(texto: string, timeoutMs = 40000): Promise<{ pcm: Buffer; sampleRate: number }> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new IAError("Falta la variable GEMINI_API_KEY en la app")
  const model = process.env.TTS_MODEL || "gemini-3.1-flash-tts-preview"
  const voz = process.env.TTS_VOICE || "Kore"

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchConReintentos(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Di esto en español de España, con tono cercano, amable y natural: ${texto}` }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } },
        },
      }),
      signal: ctrl.signal,
    })
    if (!res.ok) throw new IAError(`La voz respondió ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const json = await res.json()
    const parte = json?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data)
    if (!parte) throw new IAError("La IA no devolvió audio")
    const rate = Number(/rate=(\d+)/.exec(parte.inlineData.mimeType || "")?.[1]) || 24000
    return { pcm: Buffer.from(parte.inlineData.data, "base64"), sampleRate: rate }
  } catch (e: any) {
    if (e?.name === "AbortError") throw new IAError("La voz tardó demasiado")
    throw e
  } finally {
    clearTimeout(timer)
  }
}

import { NextRequest, NextResponse } from "next/server"
import { getUsuarioActual } from "@/lib/auth-helpers"

export const maxDuration = 30

const MODELO = process.env.GEMINI_MODEL || "gemini-2.5-flash"

const INSTRUCCIONES = `Eres el asistente de ayuda de Tranix, un sistema de gestión de alquiler de equipos para eventos (módulos, vallas, WC, mobiliario...).
Responde siempre en español, de forma breve, clara y con pasos numerados cuando expliques cómo hacer algo.
Módulos de la app: Panel, Artículos (agrupados por familias), Disponibilidad (calendario), Reservas (agrupadas por cliente), Pedidos (agrupados por cliente), Clientes, Albaranes y entregas, Facturación, Contabilidad, Informes y Configuración.
En Reservas y Pedidos hay un desplegable "Ordenar por" (cliente, fecha, importe) y cada cliente es una sección plegable.
Una reserva provisional se puede convertir en pedido desde el menú ⋯ de la reserva; el presupuesto en PDF también está en ese menú.
Si no sabes algo concreto de la app, dilo y sugiere a quién preguntar; no inventes pantallas ni botones. No pidas contraseñas ni claves.`

// Límite sencillo en memoria: 20 mensajes por minuto y usuario
const usos = new Map<string, number[]>()
function permitido(clave: string) {
  const ahora = Date.now()
  const lista = (usos.get(clave) || []).filter((t) => ahora - t < 60_000)
  if (lista.length >= 20) return false
  lista.push(ahora)
  usos.set(clave, lista)
  return true
}

export async function POST(request: NextRequest) {
  const usuario = await getUsuarioActual()
  if (!usuario) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "El asistente no está configurado (falta GEMINI_API_KEY)." }, { status: 503 })
  }
  if (!permitido(String((usuario as any).id ?? "anon"))) {
    return NextResponse.json({ error: "Demasiados mensajes seguidos. Espera un minuto." }, { status: 429 })
  }

  let mensajes: { role: "user" | "bot"; text: string }[] = []
  try {
    const body = await request.json()
    mensajes = Array.isArray(body?.mensajes) ? body.mensajes.slice(-10) : []
  } catch {
    return NextResponse.json({ error: "Petición no válida" }, { status: 400 })
  }
  if (mensajes.length === 0 || mensajes[mensajes.length - 1].role !== "user") {
    return NextResponse.json({ error: "Falta el mensaje" }, { status: 400 })
  }

  const contents = mensajes.map((m) => ({
    role: m.role === "user" ? "user" : "model",
    parts: [{ text: String(m.text ?? "").slice(0, 2000) }],
  }))

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
          contents,
          generationConfig: { maxOutputTokens: 600, temperature: 0.4 },
        }),
      },
    )
    if (!res.ok) {
      console.error("[ayuda] Gemini error", res.status)
      const msg = res.status === 429 ? "Se ha agotado la cuota gratuita por ahora. Inténtalo más tarde." : "El asistente no ha podido responder."
      return NextResponse.json({ error: msg }, { status: 502 })
    }
    const data = await res.json()
    const texto = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") || "No he podido generar respuesta."
    return NextResponse.json({ respuesta: texto })
  } catch (e) {
    console.error("[ayuda] error", e)
    return NextResponse.json({ error: "El asistente no está disponible." }, { status: 502 })
  }
}

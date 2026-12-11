"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { Bot, Send, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Msg = { role: "user" | "bot"; text: string }

const SALUDO: Msg = {
  role: "bot",
  text: "¡Hola! Soy el asistente de Tranix. Pregúntame cómo crear una reserva, convertirla en pedido, sacar un presupuesto en PDF…",
}

/** Botón flotante de ayuda (abajo a la derecha). No se muestra en el login. */
export function BotAyuda() {
  const pathname = usePathname()
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState<Msg[]>([SALUDO])
  const [texto, setTexto] = useState("")
  const [enviando, setEnviando] = useState(false)
  const fin = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth" })
  }, [mensajes, abierto])

  if (pathname?.startsWith("/login")) return null

  const enviar = async () => {
    const t = texto.trim()
    if (!t || enviando) return
    const nuevos: Msg[] = [...mensajes, { role: "user", text: t }]
    setMensajes(nuevos)
    setTexto("")
    setEnviando(true)
    try {
      const res = await fetch("/api/ayuda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensajes: nuevos.filter((m) => m !== SALUDO) }),
      })
      const data = await res.json()
      setMensajes([...nuevos, { role: "bot", text: data.respuesta || data.error || "No he podido responder." }])
    } catch {
      setMensajes([...nuevos, { role: "bot", text: "Sin conexión con el asistente." }])
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 print:hidden">
      {abierto && (
        <div className="mb-3 flex h-[28rem] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border bg-background shadow-xl">
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <span className="font-semibold">Ayuda Tranix</span>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar ayuda">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
            {mensajes.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 ${
                    m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {enviando && <p className="text-xs text-muted-foreground">Escribiendo…</p>}
            <div ref={fin} />
          </div>
          <form
            className="flex gap-2 border-t p-2"
            onSubmit={(e) => {
              e.preventDefault()
              enviar()
            }}
          >
            <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe tu duda…" maxLength={500} />
            <Button type="submit" size="icon" disabled={enviando || !texto.trim()} aria-label="Enviar">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}
      <Button onClick={() => setAbierto((a) => !a)} size="icon" className="ml-auto flex h-12 w-12 rounded-full shadow-lg" aria-label="Abrir ayuda">
        <Bot className="h-6 w-6" />
      </Button>
    </div>
  )
}

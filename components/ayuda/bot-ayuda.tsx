"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Mic, Send, ThumbsDown, ThumbsUp, Volume2, VolumeX, X, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Msg = { role: "user" | "bot"; text: string; irA?: string; irANombre?: string; voto?: "util" | "no_util" }

const SALUDO: Msg = {
  role: "bot",
  text: "¡Hola! Soy tu asistente de Tranix. Pregúntame lo que necesites, por voz o escribiendo, y te llevo a la pantalla que haga falta.",
}

/** Asistente flotante: habla, ayuda, redirige y aprende. No se muestra en el login. */
export function BotAyuda() {
  const pathname = usePathname()
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState<Msg[]>([SALUDO])
  const [texto, setTexto] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [voz, setVoz] = useState(false)
  const [escuchando, setEscuchando] = useState(false)
  const [puedeEscuchar, setPuedeEscuchar] = useState(false)
  const fin = useRef<HTMLDivElement>(null)
  const reco = useRef<any>(null)

  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    setPuedeEscuchar(!!SR)
    try {
      setVoz(localStorage.getItem("ayuda_voz") === "1")
    } catch {}
  }, [])

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth" })
  }, [mensajes, abierto])

  if (pathname?.startsWith("/login")) return null

  const hablar = (t: string) => {
    if (!voz || typeof window === "undefined" || !("speechSynthesis" in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(t)
    u.lang = "es-ES"
    const v = window.speechSynthesis.getVoices().find((x) => x.lang.startsWith("es"))
    if (v) u.voice = v
    window.speechSynthesis.speak(u)
  }

  const alternarVoz = () => {
    const nuevo = !voz
    setVoz(nuevo)
    try {
      localStorage.setItem("ayuda_voz", nuevo ? "1" : "0")
    } catch {}
    if (!nuevo && "speechSynthesis" in window) window.speechSynthesis.cancel()
  }

  const escuchar = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    if (escuchando) {
      reco.current?.stop()
      return
    }
    const r = new SR()
    r.lang = "es-ES"
    r.interimResults = false
    r.onresult = (e: any) => {
      const t = e.results?.[0]?.[0]?.transcript
      if (t) enviar(t)
    }
    r.onend = () => setEscuchando(false)
    r.onerror = () => setEscuchando(false)
    reco.current = r
    setEscuchando(true)
    r.start()
  }

  const enviar = async (forzado?: string) => {
    const t = (forzado ?? texto).trim()
    if (!t || enviando) return
    const nuevos: Msg[] = [...mensajes, { role: "user", text: t }]
    setMensajes(nuevos)
    setTexto("")
    setEnviando(true)
    try {
      const res = await fetch("/api/ayuda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensajes: nuevos.filter((m) => m !== SALUDO).map(({ role, text }) => ({ role, text })) }),
      })
      const data = await res.json()
      const respuesta = data.respuesta || data.error || "No he podido responder."
      setMensajes([...nuevos, { role: "bot", text: respuesta, irA: data.ir_a, irANombre: data.ir_a_nombre }])
      hablar(respuesta)
    } catch {
      setMensajes([...nuevos, { role: "bot", text: "Sin conexión con el asistente." }])
    } finally {
      setEnviando(false)
    }
  }

  const valorar = async (i: number, valoracion: "util" | "no_util") => {
    const bot = mensajes[i]
    const pregunta = [...mensajes.slice(0, i)].reverse().find((m) => m.role === "user")?.text || ""
    setMensajes(mensajes.map((m, k) => (k === i ? { ...m, voto: valoracion } : m)))
    fetch("/api/ayuda/valoracion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pregunta, respuesta: bot.text, valoracion }),
    }).catch(() => {})
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 print:hidden">
      {abierto && (
        <div className="mb-3 flex h-[30rem] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border bg-background shadow-xl">
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/bot-avatar.jpg" alt="" className="h-7 w-7 rounded-full object-cover" />
              <span className="font-semibold">Ayuda Tranix</span>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={alternarVoz} aria-label={voz ? "Silenciar voz" : "Activar voz"} title={voz ? "Voz activada" : "Voz desactivada"}>
                {voz ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar ayuda">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
            {mensajes.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-1"}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 ${
                    m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                  }`}
                >
                  {m.text}
                </div>
                {m.irA && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      router.push(m.irA as string)
                      setAbierto(false)
                    }}
                  >
                    Ir a {m.irANombre} <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                )}
                {m.role === "bot" && m !== SALUDO && (
                  <div className="flex gap-1 text-muted-foreground">
                    <button type="button" aria-label="Útil" disabled={!!m.voto} onClick={() => valorar(i, "util")} className={m.voto === "util" ? "text-green-600" : ""}>
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" aria-label="No útil" disabled={!!m.voto} onClick={() => valorar(i, "no_util")} className={m.voto === "no_util" ? "text-red-600" : ""}>
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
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
            {puedeEscuchar && (
              <Button type="button" size="icon" variant={escuchando ? "destructive" : "outline"} onClick={escuchar} aria-label="Hablar">
                <Mic className="h-4 w-4" />
              </Button>
            )}
            <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={escuchando ? "Te escucho…" : "Escribe tu duda…"} maxLength={500} />
            <Button type="submit" size="icon" disabled={enviando || !texto.trim()} aria-label="Enviar">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-label="Abrir ayuda"
        className="ml-auto block h-14 w-14 overflow-hidden rounded-full border-2 border-background shadow-lg"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/bot-avatar.jpg" alt="Asistente Tranix" className="h-full w-full object-cover" />
      </button>
    </div>
  )
}

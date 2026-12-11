"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Mic, Send, ThumbsDown, ThumbsUp, Volume2, VolumeX, X, ArrowRight } from "lucide-react"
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
  const [hablando, setHablando] = useState(false)
  const [puedeEscuchar, setPuedeEscuchar] = useState(false)
  const fin = useRef<HTMLDivElement>(null)
  const reco = useRef<any>(null)

  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    setPuedeEscuchar(!!SR)
    try {
      setVoz(localStorage.getItem("ayuda_voz") !== "0")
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
    u.onstart = () => setHablando(true)
    u.onend = () => setHablando(false)
    u.onerror = () => setHablando(false)
    window.speechSynthesis.speak(u)
  }

  // Safari/iOS solo deja hablar tras un gesto del usuario: "desbloqueamos" la voz al enviar.
  const desbloquearVoz = () => {
    if (!voz || !("speechSynthesis" in window)) return
    const u = new SpeechSynthesisUtterance(" ")
    u.volume = 0
    window.speechSynthesis.speak(u)
  }

  const alternarVoz = () => {
    const nuevo = !voz
    setVoz(nuevo)
    try {
      localStorage.setItem("ayuda_voz", nuevo ? "1" : "0")
    } catch {}
    if (!nuevo && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
      setHablando(false)
    }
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
    desbloquearVoz()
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
      <style>{`
        .bot-boca {
          position: absolute;
          left: 46%;
          top: 54.5%;
          width: 12%;
          height: 1.5%;
          transform: translate(-50%, -50%);
          border-radius: 50%;
          background: #4a0f1a;
          animation: bot-habla 0.42s ease-in-out infinite alternate, bot-habla-ancho 0.67s ease-in-out infinite alternate;
        }
        @keyframes bot-habla { from { height: 1%; } to { height: 6.5%; } }
        @keyframes bot-habla-ancho { from { width: 9%; } to { width: 13%; } }
      `}</style>
      {abierto && (
        <div className="mb-3 flex h-[34rem] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-xl">
          <div className="flex items-center justify-between bg-blue-700 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/bot-avatar.jpg" alt="" className="h-7 w-7 rounded-full object-cover" />
              <span className="font-semibold">Ayuda Tranix</span>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={alternarVoz} aria-label={voz ? "Silenciar voz" : "Activar voz"} title={voz ? "Voz activada" : "Voz desactivada"}>
                {voz ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  if ("speechSynthesis" in window) window.speechSynthesis.cancel()
                  setHablando(false)
                  setAbierto(false)
                }}
                aria-label="Cerrar ayuda"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="flex justify-center border-b border-gray-200 bg-gray-50 py-2">
            <div className={`relative h-24 w-24 overflow-hidden rounded-full border-2 ${hablando ? "border-blue-500" : "border-white"} shadow`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/bot-cara.jpg" alt="Asistente Tranix" className="h-full w-full object-cover" />
              {hablando && <span aria-hidden className="bot-boca" />}
            </div>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
            {mensajes.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-1"}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 ${
                    m.role === "user" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-900"
                  }`}
                >
                  {m.text}
                </div>
                {m.irA && (
                  <button
                    type="button"
                    className="inline-flex items-center rounded-md border border-blue-600 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                    onClick={() => {
                      router.push(m.irA as string)
                      setAbierto(false)
                    }}
                  >
                    Ir a {m.irANombre} <ArrowRight className="ml-1 h-3 w-3" />
                  </button>
                )}
                {m.role === "bot" && m !== SALUDO && (
                  <div className="flex gap-1 text-gray-500">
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
            {enviando && <p className="text-xs text-gray-500">Escribiendo…</p>}
            <div ref={fin} />
          </div>
          <form
            className="flex gap-2 border-t border-gray-200 bg-white p-2"
            onSubmit={(e) => {
              e.preventDefault()
              enviar()
            }}
          >
            {puedeEscuchar && (
              <button
                type="button"
                onClick={escuchar}
                aria-label="Hablar"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${escuchando ? "border-red-600 bg-red-600 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100"}`}
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
            <Input className="bg-white" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={escuchando ? "Te escucho…" : "Escribe tu duda…"} maxLength={500} />
            <button
              type="submit"
              disabled={enviando || !texto.trim()}
              aria-label="Enviar"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-label="Abrir ayuda"
        className="ml-auto block h-14 w-14 overflow-hidden rounded-full border-2 border-white shadow-lg"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/bot-avatar.jpg" alt="Asistente Tranix" className="h-full w-full object-cover" />
      </button>
    </div>
  )
}

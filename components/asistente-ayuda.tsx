"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Send, X, Loader2, Volume2, VolumeX, Mic, Square, Check } from "lucide-react"
import { obtenerSugerencias, registrarFeedbackAsistente, type AccionAsistente, type MensajeChat } from "@/app/actions/asistente-ayuda-actions"
import { AvisoFallo } from "@/components/aviso-fallo"
import type { Fallo } from "@/lib/aviso-fallo"
import { sintetizarVoz } from "@/app/actions/asistente-voz-actions"
import { interpretarOrden, ejecutarOperacion, type OperacionPendiente } from "@/app/actions/asistente-operaciones-actions"
import { AVATAR_DATA_URL, AVATAR_BOCA } from "@/components/asistente-avatar-data"

// Boca: posición del centro (x,y en % de la imagen) y ancho (% de la imagen) sobre la caricatura.
// Ajusta la posición en components/asistente-avatar-data.ts (AVATAR_BOCA)
const BOCA_DEFECTO = AVATAR_BOCA

interface Habla {
  abre: number // 0..1 apertura de la boca
  ancho: number // 0..1 0 = redonda (o), 1 = ancha (e/i)
}

function Avatar({ size, habla }: { size: number; habla?: Habla }) {
  const [fallo, setFallo] = useState(false)
  const boca = BOCA_DEFECTO
  const abre = habla?.abre ?? 0
  const ancho = habla?.ancho ?? 0.5

  // Cabeceo suave al hablar
  const movimiento = { transform: `scale(${1 + abre * 0.025}) rotate(${(ancho - 0.5) * abre * 2}deg)`, transition: "transform 60ms linear" }

  if (!fallo) {
    const wBoca = boca.w * (0.75 + ancho * 0.5)
    const hBoca = Math.max(0, abre) * boca.w * 0.55
    return (
      <div className="relative rounded-full overflow-hidden bg-white" style={{ width: size, height: size }}>
        <div style={{ ...movimiento, width: "100%", height: "100%", position: "relative" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={AVATAR_DATA_URL} alt="Tranix" onError={() => setFallo(true)} className="w-full h-full object-cover" />
          {abre > 0.04 && (
            <div
              style={{
                position: "absolute",
                left: `${boca.x}%`,
                top: `${boca.y}%`,
                width: `${wBoca}%`,
                height: `${hBoca}%`,
                transform: "translate(-50%, -50%)",
                borderRadius: "50% / 60%",
                background: "radial-gradient(ellipse at 50% 70%, #8a2b34 0%, #3a0f12 70%)",
                boxShadow: "inset 0 2px 0 rgba(255,255,255,0.55)",
                pointerEvents: "none",
              }}
            />
          )}
        </div>
      </div>
    )
  }
  const rx = 7 + ancho * 11
  const ry = 1.6 + abre * 11
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Tranix" style={movimiento}>
      <circle cx="50" cy="50" r="50" fill="#4f46e5" />
      <ellipse cx="50" cy="55" rx="30" ry="34" fill="#fcd9b6" />
      <path d="M18 48c0-24 14-34 32-34s32 10 32 34c-6-12-18-18-32-18S24 36 18 48z" fill="#3b2a20" />
      <circle cx="38" cy="54" r="5" fill="#fff" />
      <circle cx="62" cy="54" r="5" fill="#fff" />
      <circle cx="39" cy="55" r="2.5" fill="#222" />
      <circle cx="63" cy="55" r="2.5" fill="#222" />
      <ellipse cx="50" cy={73 + ry * 0.3} rx={rx} ry={ry} fill="#7a1f27" stroke="#a33" strokeWidth="1.5" />
      {abre > 0.25 && <rect x={50 - rx * 0.7} y={73 + ry * 0.3 - ry} width={rx * 1.4} height={Math.min(3.5, ry * 0.5)} rx="1" fill="#fff" />}
    </svg>
  )
}

// WAV válido (silencio) para desbloquear el audio en iOS dentro del gesto del usuario
function crearSilencioUrl(): string {
  const rate = 8000
  const n = rate / 4
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true)
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true)
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }))
}

interface Msg extends MensajeChat {
  acciones?: AccionAsistente[]
  voto?: boolean
  operacion?: OperacionPendiente
  estadoOp?: "pendiente" | "ejecutando" | "hecha" | "fallida" | "cancelada"
  fallo?: Fallo & { directo: boolean }
}

// Respuestas habladas para confirmar o cancelar una operación preparada
const reSi = /^(s[ií]|vale|ok|okey|confirm[oa]?|adelante|hazlo|dale|de acuerdo|perfecto|correcto|claro)(?=$|[\s,.!¡?¿])/i
const reNo = /^(no|cancela|cancelar|d[eé]jalo|olv[ií]dalo|para|espera)(?=$|[\s,.!¡?¿])/i

export function AsistenteAyuda() {
  const pathname = usePathname() || "/"
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState("")
  const [cargando, setCargando] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([
    { rol: "bot", texto: "¡Hola! Soy Tranix. Pulsa el micrófono y dime lo que necesitas: crear una reserva o un pedido, dar de alta un cliente, enviar un presupuesto por correo, consultar disponibilidad… Antes de cambiar nada te pediré confirmación." },
  ])
  const fin = useRef<HTMLDivElement>(null)
  const [vozOn, setVozOn] = useState(true)
  const [habla, setHabla] = useState<Habla>({ abre: 0, ancho: 0.5 })
  const ctxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number>(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const urlRef = useRef<string | null>(null)
  const silencioRef = useRef<string | null>(null)
  const pendienteRef = useRef<string | null>(null)
  const [avisoVoz, setAvisoVoz] = useState("")
  const [sugeridas, setSugeridas] = useState(false)
  const [estadoVoz, setEstadoVoz] = useState("")
  const [escuchando, setEscuchando] = useState(false)
  const recRef = useRef<any>(null)

  useEffect(() => {
    try {
      if (localStorage.getItem("tranix_voz") === "off") setVozOn(false)
    } catch {}
    return () => {
      cancelAnimationFrame(rafRef.current)
      audioRef.current?.pause()
    }
  }, [])

  const pararVoz = () => {
    cancelAnimationFrame(rafRef.current)
    try {
      audioRef.current?.pause()
    } catch {}
    if (typeof window !== "undefined") window.speechSynthesis?.cancel()
    setHabla({ abre: 0, ancho: 0.5 })
  }

  // Debe llamarse dentro de un gesto del usuario (iPad/Safari bloquea el audio si no).
  // Se "desbloquea" un elemento <audio> con un sonido en silencio; luego se reutiliza.
  const prepararAudio = () => {
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC && !ctxRef.current) ctxRef.current = new AC()
      ctxRef.current?.resume()
      if (!audioRef.current) {
        const a = new Audio()
        a.setAttribute("playsinline", "")
        audioRef.current = a
      }
      if (!silencioRef.current) silencioRef.current = crearSilencioUrl()
      audioRef.current.src = silencioRef.current
      audioRef.current.muted = false
      audioRef.current.play().catch(() => {})
    } catch {}
  }

  // Prueba local: pitido de 0,6 s generado en el navegador (sin servidor ni IA)
  const probarSonido = async () => {
    prepararAudio()
    setEstadoVoz("Probando sonido del dispositivo...")
    try {
      const rate = 22050
      const n = Math.floor(rate * 0.6)
      const buf = new ArrayBuffer(44 + n * 2)
      const v = new DataView(buf)
      const w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
      w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true)
      v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true)
      v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true)
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 660 * i) / rate) * 12000 * Math.min(1, (n - i) / 2000), true)
      const a = audioRef.current || new Audio()
      audioRef.current = a
      a.src = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }))
      a.muted = false
      a.volume = 1
      await a.play()
      setEstadoVoz("Pitido enviado. Si no lo oyes: sube el volumen y desactiva el modo silencio del iPad.")
    } catch (e: any) {
      setEstadoVoz(`El navegador bloqueó el audio (${e?.name || "error"}). Toca otra vez el botón.`)
    }
  }

  const hablarConNavegador = (texto: string) => {
    const synth = window.speechSynthesis
    if (!synth) return
    const u = new SpeechSynthesisUtterance(texto)
    u.lang = "es-ES"
    const voz = synth.getVoices().find((v) => v.lang.startsWith("es"))
    if (voz) u.voice = voz
    let t = 0
    let timer: any
    u.onstart = () => {
      timer = setInterval(() => {
        t += 1
        setHabla({ abre: 0.25 + 0.55 * Math.abs(Math.sin(t * 1.7)) * (0.6 + 0.4 * Math.random()), ancho: 0.3 + 0.5 * Math.abs(Math.sin(t * 0.9)) })
      }, 90)
    }
    const terminar = () => {
      clearInterval(timer)
      setHabla({ abre: 0, ancho: 0.5 })
    }
    u.onend = terminar
    u.onerror = terminar
    synth.speak(u)
  }

  // Calcula, a partir del audio ya decodificado, la apertura y la forma de la boca en cada instante (60 fps)
  const calcularEnvolvente = (buffer: AudioBuffer) => {
    const datos = buffer.getChannelData(0)
    const fps = 60
    const paso = Math.max(1, Math.floor(buffer.sampleRate / fps))
    const n = Math.ceil(datos.length / paso)
    const rms = new Float32Array(n)
    const brillo = new Float32Array(n)
    for (let f = 0; f < n; f++) {
      let suma = 0
      let cruces = 0
      const ini = f * paso
      const fin = Math.min(datos.length, ini + paso)
      for (let i = ini; i < fin; i++) {
        suma += datos[i] * datos[i]
        if (i > ini && datos[i] * datos[i - 1] < 0) cruces++
      }
      rms[f] = Math.sqrt(suma / Math.max(1, fin - ini))
      brillo[f] = cruces / Math.max(1, fin - ini) // tasa de cruces por cero ~ "brillo" del sonido
    }
    const orden = Array.from(rms).sort((x, y) => x - y)
    const ref = orden[Math.floor(orden.length * 0.92)] || 0.1
    return { rms, brillo, ref, fps }
  }

  const reproducir = async (texto: string) => {
    pararVoz()
    setAvisoVoz("")
    setEstadoVoz("Generando voz...")
    const r = await sintetizarVoz(texto)
    if (!r.success || !r.wavBase64) {
      setAvisoVoz(r.error ? `Voz no disponible: ${r.error}` : "Voz no disponible")
      return hablarConNavegador(texto)
    }
    try {
      setEstadoVoz(`Audio recibido (${Math.round((r.wavBase64.length * 0.75) / 1024)} KB). Reproduciendo...`)
      const bin = atob(r.wavBase64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)

      let env: ReturnType<typeof calcularEnvolvente> | null = null
      try {
        if (ctxRef.current) {
          const copia = bytes.buffer.slice(0) as ArrayBuffer
          const buffer: AudioBuffer = await new Promise((ok, ko) => ctxRef.current!.decodeAudioData(copia, ok, ko))
          env = calcularEnvolvente(buffer)
        }
      } catch {
        env = null
      }

      const audio = audioRef.current || new Audio()
      audioRef.current = audio
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }))
      audio.src = urlRef.current
      audio.volume = 1
      audio.muted = false

      let abreSuave = 0
      let anchoSuave = 0.5
      let tick = 0
      const bucle = () => {
        tick++
        let objAbre: number
        let objAncho: number
        if (env) {
          const i = Math.min(env.rms.length - 1, Math.floor(audio.currentTime * env.fps))
          objAbre = Math.min(1, Math.max(0, (env.rms[i] / env.ref) * 1.1 - 0.08))
          objAncho = Math.min(1, Math.max(0, env.brillo[i] * 9))
        } else {
          objAbre = 0.2 + 0.6 * Math.abs(Math.sin(tick * 0.45)) * (0.6 + 0.4 * Math.random())
          objAncho = 0.5 + 0.4 * Math.sin(tick * 0.2)
        }
        abreSuave += (objAbre - abreSuave) * 0.55
        anchoSuave += (objAncho - anchoSuave) * 0.3
        setHabla({ abre: abreSuave, ancho: anchoSuave })
        rafRef.current = requestAnimationFrame(bucle)
      }
      audio.onended = () => {
        setEstadoVoz("Fin de la reproducción")
        cancelAnimationFrame(rafRef.current)
        setHabla({ abre: 0, ancho: 0.5 })
      }
      try {
        await audio.play()
      } catch (e: any) {
        if (e?.name === "NotAllowedError") {
          pendienteRef.current = texto
          setEstadoVoz("Toca cualquier parte del chat para oír la respuesta")
          setAvisoVoz("El iPad pide un toque para reproducir audio. Toca el chat y sonará.")
          return
        }
        throw e
      }
      pendienteRef.current = null
      setEstadoVoz(env ? "Reproduciendo (boca sincronizada)" : "Reproduciendo (boca aproximada)")
      bucle()
    } catch (e: any) {
      setEstadoVoz(`Error al reproducir: ${e?.name || "desconocido"}`)
      setAvisoVoz("El navegador bloqueó el audio. Pulsa 🔊 «Escuchar» bajo el mensaje y revisa el volumen y el modo silencio del iPad.")
      hablarConNavegador(texto)
    }
  }

  const alternarVoz = () => {
    const nuevo = !vozOn
    setVozOn(nuevo)
    try {
      localStorage.setItem("tranix_voz", nuevo ? "on" : "off")
    } catch {}
    if (!nuevo) pararVoz()
    else prepararAudio()
  }

  // Al abrir el chat por primera vez, Tranix propone lo que requiere atención
  useEffect(() => {
    if (!abierto || sugeridas) return
    setSugeridas(true)
    obtenerSugerencias()
      .then((lista) => {
        if (!lista.length) return
        setMsgs((m) => [
          ...m,
          {
            rol: "bot",
            texto: "Esto es lo que veo hoy en tu negocio:\n" + lista.map((x) => `• ${x.texto}`).join("\n"),
            acciones: lista.slice(0, 3).map((x) => ({ ruta: x.ruta, etiqueta: "Ir a " + x.ruta.replace("/", "") || "Inicio" })),
          },
        ])
      })
      .catch(() => {})
  }, [abierto, sugeridas])

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth" })
  }, [msgs, abierto])

  if (pathname.startsWith("/login") || pathname.includes("/firmar")) return null

  const decir = (t: string) => {
    if (vozOn) reproducir(t)
  }

  const confirmar = async (i: number) => {
    const m = msgs[i]
    if (!m?.operacion || m.estadoOp !== "pendiente") return
    prepararAudio()
    setMsgs((arr) => arr.map((x, j) => (j === i ? { ...x, estadoOp: "ejecutando" as const } : x)))
    setCargando(true)
    try {
      const r = await ejecutarOperacion(m.operacion)
      setMsgs((arr) => [
        ...arr.map((x, j) => (j === i ? { ...x, estadoOp: (r.success ? "hecha" : "fallida") as Msg["estadoOp"] } : x)),
        { rol: "bot", texto: r.success ? `Hecho. ${r.mensaje}` : `No se ha podido: ${r.mensaje}`, acciones: r.ruta ? [{ ruta: r.ruta, etiqueta: "Abrir" }] : undefined },
      ])
      decir(r.success ? `Hecho. ${r.mensaje}` : `No se ha podido. ${r.mensaje}`)
      if (r.success) router.refresh()
    } catch {
      setMsgs((arr) => [...arr.map((x, j) => (j === i ? { ...x, estadoOp: "fallida" as const } : x)), { rol: "bot", texto: "No he podido conectar. Inténtalo de nuevo." }])
    } finally {
      setCargando(false)
    }
  }

  const descartar = (i: number) => {
    setMsgs((arr) => [...arr.map((x, j) => (j === i ? { ...x, estadoOp: "cancelada" as const } : x)), { rol: "bot", texto: "Vale, no hago nada." }])
    decir("Vale, no hago nada.")
  }

  const enviar = async (dicho?: string) => {
    const t = (dicho ?? texto).trim()
    if (!t || cargando) return
    prepararAudio()
    setTexto("")

    // ¿Hay una operación esperando confirmación? Un "sí" o un "no" la resuelve.
    const iPend = msgs.map((m) => m.estadoOp).lastIndexOf("pendiente")
    if (iPend >= 0 && t.split(/\s+/).length <= 4 && (reSi.test(t) || reNo.test(t))) {
      setMsgs((m) => [...m, { rol: "user", texto: t }])
      if (reSi.test(t)) await confirmar(iPend)
      else descartar(iPend)
      return
    }

    // Cualquier otra cosa sustituye a la operación pendiente
    const nuevo: Msg[] = [...msgs.map((m) => (m.estadoOp === "pendiente" ? { ...m, estadoOp: "cancelada" as const } : m)), { rol: "user", texto: t }]
    setMsgs(nuevo)
    setCargando(true)
    try {
      const r = await interpretarOrden(nuevo.map(({ rol, texto }) => ({ rol, texto })), pathname)
      setMsgs((m) => [
        ...m,
        {
          rol: "bot",
          texto: r.success ? r.respuesta! : r.error || "Ha habido un error",
          acciones: r.acciones,
          operacion: r.operacion,
          fallo: r.fallo,
          estadoOp: r.operacion ? "pendiente" : undefined,
        },
      ])
      if (r.success && r.respuesta) decir(r.respuesta)
    } catch {
      setMsgs((m) => [...m, { rol: "bot", texto: "No he podido conectar. Inténtalo de nuevo." }])
    } finally {
      setCargando(false)
    }
  }

  // Dictado con el reconocimiento de voz del navegador (Chrome, Edge y Safari)
  const escuchar = () => {
    if (escuchando) {
      recRef.current?.stop()
      return
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      setAvisoVoz("Este navegador no permite dictar. Usa Chrome, Edge o Safari, o el micrófono del teclado del móvil.")
      return
    }
    prepararAudio()
    pararVoz()
    const rec = new SR()
    rec.lang = "es-ES"
    rec.interimResults = true
    rec.continuous = false
    let final = ""
    rec.onresult = (e: any) => {
      let parcial = ""
      for (let k = e.resultIndex; k < e.results.length; k++) {
        if (e.results[k].isFinal) final += e.results[k][0].transcript
        else parcial += e.results[k][0].transcript
      }
      setTexto((final + parcial).trim())
    }
    rec.onerror = (e: any) => {
      if (e?.error === "not-allowed" || e?.error === "service-not-allowed") setAvisoVoz("Permite el uso del micrófono para esta web en el navegador.")
      else if (e?.error !== "no-speech" && e?.error !== "aborted") setAvisoVoz(`El dictado falló (${e?.error || "error"}). Inténtalo otra vez.`)
    }
    rec.onend = () => {
      setEscuchando(false)
      recRef.current = null
      if (final.trim()) enviar(final.trim())
    }
    recRef.current = rec
    setAvisoVoz("")
    setEscuchando(true)
    try {
      rec.start()
    } catch {
      setEscuchando(false)
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 print:hidden">
      {abierto ? (
        <div onPointerDown={() => { if (pendienteRef.current) { const t = pendienteRef.current; pendienteRef.current = null; prepararAudio(); reproducir(t) } }} className="w-[min(92vw,380px)] h-[min(75vh,540px)] bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
            <Avatar size={72} habla={habla} />
            <div className="flex-1">
              <p className="font-semibold leading-tight">Tranix</p>
              <p className="text-xs text-gray-500">{escuchando ? "Te escucho..." : habla.abre > 0.04 ? "Hablando..." : "Asistente por voz"}</p>
            </div>
            <button onClick={alternarVoz} aria-label={vozOn ? "Silenciar voz" : "Activar voz"} className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-800">
              {vozOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
            <button
              onClick={() => {
                pararVoz()
                setAbierto(false)
              }}
              aria-label="Cerrar"
              className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="px-4 py-1 text-[11px] text-gray-500 border-b border-gray-200 flex items-center gap-2">
            <span className="flex-1">{estadoVoz || "Voz lista · v3"}</span>
            <button onClick={probarSonido} className="text-indigo-600 hover:underline whitespace-nowrap">
              🔔 Probar sonido
            </button>
          </div>
          {avisoVoz && <p className="px-4 py-1 text-xs text-amber-700 bg-amber-50 border-b border-amber-200">{avisoVoz}</p>}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-sm">
            {msgs.map((m, i) => (
              <div key={i} className={m.rol === "user" ? "flex justify-end" : "flex gap-2"}>
                {m.rol === "bot" && <Avatar size={24} />}
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 whitespace-pre-wrap ${m.rol === "user" ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100"}`}>
                  {m.texto}
                  {m.rol === "bot" && i > 0 && (
                    <button
                      onClick={() => {
                        prepararAudio()
                        reproducir(m.texto)
                      }}
                      className="block mt-1 text-xs text-indigo-600 hover:underline"
                    >
                      🔊 Escuchar
                    </button>
                  )}
                  {m.rol === "bot" && i > 1 && (
                    <span className="flex gap-2 mt-1">
                      {[true, false].map((u) => (
                        <button
                          key={String(u)}
                          disabled={m.voto !== undefined}
                          onClick={() => {
                            const pregunta = [...msgs.slice(0, i)].reverse().find((x) => x.rol === "user")?.texto || ""
                            registrarFeedbackAsistente(pregunta, m.texto, u)
                            setMsgs((arr) => arr.map((x, j) => (j === i ? { ...x, voto: u } : x)))
                          }}
                          className={`text-xs px-1 rounded ${m.voto === u ? "bg-indigo-100" : "opacity-60 hover:opacity-100"}`}
                          aria-label={u ? "Útil" : "No útil"}
                        >
                          {u ? "👍" : "👎"}
                        </button>
                      ))}
                    </span>
                  )}
                  {m.operacion && (
                    <div className="mt-2 rounded-xl border border-indigo-200 bg-white text-gray-900 p-2 space-y-1">
                      <p className="font-semibold text-xs">{m.operacion.titulo}</p>
                      <ul className="text-xs space-y-0.5">
                        {m.operacion.detalles.map((d, k) => (
                          <li key={k}>{d}</li>
                        ))}
                      </ul>
                      {m.operacion.avisos.map((a, k) => (
                        <p key={k} className="text-xs text-amber-700">⚠ {a}</p>
                      ))}
                      {m.estadoOp === "pendiente" ? (
                        <div className="flex gap-2 pt-1">
                          <button onClick={() => confirmar(i)} disabled={cargando} className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-full bg-indigo-600 text-white disabled:opacity-50">
                            <Check className="w-3 h-3" /> Sí, hazlo
                          </button>
                          <button onClick={() => descartar(i)} disabled={cargando} className="text-xs px-3 py-1.5 rounded-full border border-gray-300">
                            No
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-gray-500">
                          {{ ejecutando: "Haciéndolo...", hecha: "Hecho ✓", fallida: "No se pudo hacer", cancelada: "Cancelado" }[m.estadoOp || "cancelada"]}
                        </p>
                      )}
                    </div>
                  )}
                  {m.fallo && <AvisoFallo fallo={m.fallo} />}
                  {m.acciones && m.acciones.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {m.acciones.map((a) => (
                        <button
                          key={a.ruta}
                          onClick={() => {
                            router.push(a.ruta)
                            setAbierto(false)
                          }}
                          className="text-xs px-2 py-1 rounded-full border border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
                        >
                          {a.etiqueta} →
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {cargando && (
              <div className="flex gap-2 items-center text-gray-500">
                <Avatar size={24} /> <Loader2 className="w-4 h-4 animate-spin" />
              </div>
            )}
            <div ref={fin} />
          </div>
          <form
            className="flex gap-2 p-3 border-t border-gray-200 dark:border-gray-800"
            onSubmit={(e) => {
              e.preventDefault()
              enviar()
            }}
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={escuchando ? "Te escucho..." : "Habla o escribe lo que necesitas"}
              maxLength={1500}
              className="flex-1 border border-gray-300 rounded-full px-4 py-2 text-sm bg-white text-gray-900 placeholder:text-gray-400"
            />
            <button
              type="button"
              onClick={escuchar}
              disabled={cargando}
              aria-label={escuchando ? "Dejar de escuchar" : "Hablar"}
              className={`p-2 rounded-full text-white disabled:opacity-50 ${escuchando ? "bg-red-600 animate-pulse" : "bg-emerald-600"}`}
            >
              {escuchando ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button type="submit" disabled={cargando || !texto.trim()} aria-label="Enviar" className="p-2 rounded-full bg-indigo-600 text-white disabled:opacity-50">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button onClick={() => setAbierto(true)} aria-label="Abrir asistente" className="rounded-full shadow-xl ring-4 ring-white hover:scale-105 transition bg-white">
          <Avatar size={64} habla={habla} />
        </button>
      )}
    </div>
  )
}

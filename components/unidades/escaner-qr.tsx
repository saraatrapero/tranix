"use client"

import { useEffect, useRef, useState } from "react"
import jsQR from "jsqr"
import { Button } from "@/components/ui/button"
import { Loader2, X } from "lucide-react"

/**
 * Lector de QR con la cámara (funciona en iPhone, iPad y Android sin instalar nada).
 * Llama a onCodigo con el texto de cada QR distinto que lee; sigue abierto para leer varios.
 */
export function EscanerQR({ onCodigo, onCerrar, titulo = "Escanear etiqueta" }: { onCodigo: (texto: string) => void; onCerrar: () => void; titulo?: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const ultimo = useRef<{ texto: string; t: number }>({ texto: "", t: 0 })
  const [error, setError] = useState("")
  const [listo, setListo] = useState(false)

  useEffect(() => {
    let stream: MediaStream | null = null
    let raf = 0
    let vivo = true
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
        if (!vivo || !video.current) return
        video.current.srcObject = stream
        video.current.setAttribute("playsinline", "true")
        await video.current.play()
        setListo(true)
        const leer = () => {
          const v = video.current
          const c = lienzo.current
          if (!vivo || !v || !c) return
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            const w = v.videoWidth
            const h = v.videoHeight
            c.width = w
            c.height = h
            const ctx = c.getContext("2d", { willReadFrequently: true })
            if (ctx) {
              ctx.drawImage(v, 0, 0, w, h)
              const img = ctx.getImageData(0, 0, w, h)
              const r = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })
              const ahora = Date.now()
              // El mismo QR no se repite hasta pasados 3 segundos
              if (r?.data && (r.data !== ultimo.current.texto || ahora - ultimo.current.t > 3000)) {
                ultimo.current = { texto: r.data, t: ahora }
                try {
                  navigator.vibrate?.(80)
                } catch {
                  /* sin vibración */
                }
                onCodigo(r.data)
              }
            }
          }
          raf = requestAnimationFrame(leer)
        }
        raf = requestAnimationFrame(leer)
      } catch {
        setError("No se puede usar la cámara. Revisa que el navegador tenga permiso para usarla.")
      }
    })()
    return () => {
      vivo = false
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onCodigo])

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-3" role="dialog" aria-label={titulo}>
      <div className="flex items-center justify-between text-white">
        <p className="font-medium">{titulo}</p>
        <Button size="icon" variant="ghost" className="text-white hover:bg-white/10" onClick={onCerrar} aria-label="Cerrar">
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="relative mx-auto mt-3 w-full max-w-md flex-1">
        <video ref={video} className="h-full max-h-[70vh] w-full rounded-lg object-cover" muted />
        <canvas ref={lienzo} className="hidden" />
        {!listo && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        )}
        <div className="pointer-events-none absolute inset-[15%] rounded-xl border-4 border-white/70" />
      </div>
      {error ? <p className="mt-3 text-center text-sm text-red-300">{error}</p> : <p className="mt-3 text-center text-sm text-white/80">Apunta a la etiqueta QR de la caseta, WC o valla.</p>}
    </div>
  )
}

/** Extrae el id de unidad de un QR de etiqueta (…/u/<id>). */
export function idUnidadDeQR(texto: string): string | null {
  const m = String(texto || "").match(/\/u\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)
  return m ? m[1] : null
}

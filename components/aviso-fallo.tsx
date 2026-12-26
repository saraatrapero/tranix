"use client"

import { useState } from "react"
import { enviarFalloAlProgramador } from "@/app/actions/aviso-fallo-actions"
import { enlaceAvisoFallo, type Fallo } from "@/lib/aviso-fallo"

const BOTON = "inline-block rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"

/** Resumen del fallo que ha entendido el asistente. Nada sale de aquí sin que la persona lo pulse. */
export function AvisoFallo({ fallo }: { fallo: Fallo & { directo: boolean } }) {
  const [estado, setEstado] = useState<"" | "enviando" | "enviado">("")
  const [url, setUrl] = useState("")
  const [error, setError] = useState("")
  const enlace = enlaceAvisoFallo(fallo)

  const enviar = async () => {
    setEstado("enviando")
    setError("")
    const r = await enviarFalloAlProgramador(fallo).catch(() => ({ success: false, error: "No se ha podido enviar", url: undefined }))
    setEstado(r.success ? "enviado" : "")
    if (r.success) setUrl(r.url || "")
    else setError(r.error || "No se ha podido enviar")
  }

  return (
    <div className="mt-2 space-y-1 rounded-lg border border-gray-300 bg-white p-2 text-xs text-gray-800">
      <p><strong>Pantalla:</strong> {fallo.pantalla}</p>
      {fallo.pasos && <p><strong>Qué has hecho:</strong> {fallo.pasos}</p>}
      {fallo.resultado && <p><strong>Qué ha pasado:</strong> {fallo.resultado}</p>}
      <p className="text-gray-600">Comprueba que no haya datos de clientes.</p>
      {estado === "enviado" ? (
        <p role="status">
          Enviado al programador. {url && <a className="text-indigo-600 underline" href={url} target="_blank" rel="noopener noreferrer">Ver el aviso</a>}
        </p>
      ) : fallo.directo && !error ? (
        <button type="button" className={BOTON} disabled={estado === "enviando"} onClick={enviar}>
          {estado === "enviando" ? "Enviando..." : "Enviar al programador"}
        </button>
      ) : (
        <a className={BOTON} href={enlace} target="_blank" rel="noopener noreferrer">Enviar al programador</a>
      )}
      {error && <p role="alert" className="text-red-700">{error}. Puedes enviarlo desde GitHub con el botón.</p>}
    </div>
  )
}

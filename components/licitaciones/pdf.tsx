"use client"

import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { Loader2, Upload } from "lucide-react"

const MAX_MB = 4

export async function leerPdf(file: File, modo: "pliego" | "anexo"): Promise<any> {
  if (file.size > MAX_MB * 1024 * 1024) return { success: false, error: `El PDF supera los ${MAX_MB} MB. Prueba a dividirlo o a reducirlo.` }
  const fd = new FormData()
  fd.append("file", file)
  fd.append("modo", modo)
  try {
    const r = await fetch("/api/licitaciones/leer", { method: "POST", body: fd })
    return await r.json()
  } catch {
    return { success: false, error: "No se pudo leer el PDF. Inténtalo de nuevo." }
  }
}

export function BotonPdf({ texto, ocupado, onFile, principal }: { texto: string; ocupado: boolean; onFile: (f: File) => void; principal?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf"
        className="hidden"
        aria-label={texto}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) onFile(f)
        }}
      />
      <Button
        type="button"
        variant={principal ? "default" : "outline"}
        className={principal ? "bg-orange-500 text-white hover:bg-orange-600" : ""}
        disabled={ocupado}
        onClick={() => ref.current?.click()}
      >
        {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
        {ocupado ? "Leyendo…" : texto}
      </Button>
    </>
  )
}

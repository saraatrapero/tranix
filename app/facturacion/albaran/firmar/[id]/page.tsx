"use client"

import { useParams, useRouter } from "next/navigation"
import { useRef, useState } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Check, Eraser } from "lucide-react"
import { updateAlbaranFirma } from "@/app/actions/albaranes-actions"

export default function FirmarAlbaranPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const albaranId = params.id
  const sigCanvas = useRef<SignatureCanvas>(null)
  const [nombre, setNombre] = useState("")
  const [dni, setDni] = useState("")
  const [observaciones, setObservaciones] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [firmado, setFirmado] = useState(false)

  const clearSignature = () => sigCanvas.current?.clear()

  const handleSave = async () => {
    if (!nombre || !dni) {
      alert("Por favor, rellena tu nombre y DNI.")
      return
    }
    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      alert("Por favor, firma el albarán.")
      return
    }
    setIsSaving(true)

    const getCanvasFromSig = (sig: any): HTMLCanvasElement | null => {
      if (!sig) return null
      try {
        if (typeof sig.getTrimmedCanvas === 'function') {
          const c = sig.getTrimmedCanvas()
          if (c) return c
        }
        if (typeof sig.getCanvas === 'function') {
          const c2 = sig.getCanvas()
          if (c2) return c2
        }
        if (sig.canvas) return sig.canvas
        if (sig._canvas) return sig._canvas
        const container = typeof sig.getContainer === 'function' ? sig.getContainer() : sig
        if (container && container.querySelector) {
          const found = container.querySelector('canvas')
          if (found) return found as HTMLCanvasElement
        }
      } catch (err) {
        console.error('[FirmarAlbaran] getCanvasFromSig error:', err)
      }
      return null
    }

    try {
      const canvasEl = getCanvasFromSig(sigCanvas.current)
      if (!canvasEl) {
        console.error('[FirmarAlbaran] No se pudo resolver canvas. sigCanvas.current =', sigCanvas.current)
        throw new Error('El canvas de firma no está correctamente inicializado. Intenta borrar y firmar de nuevo.')
      }

      const firma = canvasEl.toDataURL('image/png')
      await updateAlbaranFirma(albaranId, { nombre, dni, firma, observaciones })
      setFirmado(true)
    } catch (e: any) {
      console.error('[Firma] Error (detallado):', e)
      alert(`Error al firmar: ${e.message || 'Por favor, inténtalo de nuevo.'}`)
    } finally {
      setIsSaving(false)
    }
  }

  if (firmado) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="w-full max-w-xl">
          <CardContent className="pt-6 text-center space-y-4">
            <div className="flex justify-center">
              <div className="rounded-full bg-green-100 p-3">
                <Check className="w-8 h-8 text-green-600" />
              </div>
            </div>
            <h2 className="text-2xl font-bold">¡Albarán firmado correctamente!</h2>
            <p className="text-muted-foreground">
              El documento ha sido firmado por <strong>{nombre}</strong>.
            </p>
            <p className="text-sm text-muted-foreground">
              Puedes cerrar esta ventana.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Firmar Albarán</CardTitle>
          <CardDescription>Introduce tus datos y firma para completar la entrega/recogida.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input placeholder="Nombre completo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Input placeholder="DNI / NIF" value={dni} onChange={(e) => setDni(e.target.value)} />
          <Textarea
            placeholder="Observaciones (opcional)"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            rows={3}
          />
          <div className="border rounded-md overflow-hidden">
            <div className="p-2 flex justify-between items-center bg-muted/50">
              <span className="text-sm">Área de firma</span>
              <Button variant="ghost" size="sm" type="button" onClick={clearSignature}>
                <Eraser className="w-4 h-4 mr-1" /> Borrar
              </Button>
            </div>
            <SignatureCanvas
              ref={sigCanvas}
              canvasProps={{ width: 640, height: 240, className: "w-full" }}
              penColor="black"
              minWidth={1}
              maxWidth={2}
            />
          </div>
          <Button onClick={handleSave} disabled={!nombre || !dni || isSaving} className="w-full">
            <Check className="w-4 h-4 mr-2" /> {isSaving ? "Guardando..." : "Aceptar y firmar"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

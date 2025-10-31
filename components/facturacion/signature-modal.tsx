"use client"

import { useState, useRef } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Eraser, Check } from "lucide-react"
import { updateAlbaranFirma } from "@/app/actions/albaranes-actions"

export function SignatureModal({
  albaranId,
  onClose,
  onSignatureSave,
  isOpen,
}: {
  albaranId: string
  onClose: () => void
  onSignatureSave: () => void
  isOpen: boolean
}) {
  const [nombre, setNombre] = useState("")
  const [dni, setDni] = useState("")
  const [observaciones, setObservaciones] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const sigCanvas = useRef<SignatureCanvas>(null)

  const clearSignature = () => sigCanvas.current?.clear()

  const handleSave = async () => {
    if (!nombre || !dni) {
      alert("Por favor, rellena tu nombre y DNI.")
      return
    }

    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      alert("Por favor, firma el albarán con el ratón o el dedo.")
      return
    }

    setIsSaving(true)

    // Helper: intenta obtener un canvas desde la instancia de SignatureCanvas con varios fallbacks
    const getCanvasFromSig = (sig: any): HTMLCanvasElement | null => {
      if (!sig) return null
      try {
        // 1) getTrimmedCanvas()
        if (typeof sig.getTrimmedCanvas === "function") {
          const c = sig.getTrimmedCanvas()
          if (c) return c
        }

        // 2) getCanvas()
        if (typeof sig.getCanvas === "function") {
          const c2 = sig.getCanvas()
          if (c2) return c2
        }

        // 3) propiedad directa .canvas o ._canvas
        if (sig.canvas) return sig.canvas
        if (sig._canvas) return sig._canvas

        // 4) intentar buscar <canvas> dentro del contenedor
        // sig puede ser el nodo contenedor o tener método getContainer
        const container = typeof sig.getContainer === 'function' ? sig.getContainer() : sig
        if (container && container.querySelector) {
          const found = container.querySelector('canvas')
          if (found) return found as HTMLCanvasElement
        }
      } catch (e) {
        console.error('[SignatureModal] getCanvasFromSig error:', e)
      }
      return null
    }

    try {
      const canvasEl = getCanvasFromSig(sigCanvas.current)

      if (!canvasEl) {
        console.error('[SignatureModal] No se pudo resolver canvas. sigCanvas.current =', sigCanvas.current)
        throw new Error('El canvas de firma no está correctamente inicializado. Intenta borrar y firmar de nuevo.')
      }

      // Convertir a imagen
      const signatureImageBase64 = canvasEl.toDataURL('image/png')

      await updateAlbaranFirma(albaranId, {
        nombre,
        dni,
        firma: signatureImageBase64,
        observaciones,
      })

      alert(`Albarán firmado con éxito por ${nombre}.`)
      onSignatureSave()
    } catch (error: any) {
      console.error('[v0] Error al guardar firma (detallado):', error)
      alert(error.message || 'Error al guardar la firma. Por favor, inténtalo de nuevo.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px] p-0">
        <DialogTitle className="sr-only">Firmar Albarán</DialogTitle>
        <Card className="border-none shadow-none">
          <CardHeader>
            <CardTitle className="text-2xl">Firmar Albarán</CardTitle>
            <CardDescription>
              Introduce tus datos y firma. Una vez aceptado, este documento quedará bloqueado.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Input
              placeholder="Nombre Completo del Receptor"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
            <Input placeholder="DNI / NIF" value={dni} onChange={(e) => setDni(e.target.value)} required />

            <Textarea
              placeholder="Observaciones (opcional)"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              rows={3}
            />

            <div className="border border-input rounded-lg overflow-hidden">
              <div className="p-2 bg-gray-50 flex justify-between items-center">
                <span className="text-sm font-medium text-gray-700">Área de Firma</span>
                <Button variant="ghost" size="sm" onClick={clearSignature} type="button">
                  <Eraser className="w-4 h-4 mr-1" /> Borrar
                </Button>
              </div>
              <SignatureCanvas
                ref={sigCanvas}
                canvasProps={{
                  width: 448,
                  height: 200,
                  className: "sigCanvas w-full cursor-crosshair",
                }}
                penColor="black"
                minWidth={1}
                maxWidth={2}
              />
            </div>

            <Button onClick={handleSave} disabled={!nombre || !dni || isSaving} className="w-full">
              <Check className="w-4 h-4 mr-2" />
              {isSaving ? "Guardando..." : "Aceptar y Firmar Albarán"}
            </Button>
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}

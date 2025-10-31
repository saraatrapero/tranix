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

    try {
      const componentInstance = sigCanvas.current as any
      
      let canvasElement: HTMLCanvasElement | null = null
      
      // 1. Intentar desde _sigPad._canvas
      if (componentInstance._sigPad && componentInstance._sigPad._canvas) {
        canvasElement = componentInstance._sigPad._canvas
        console.log('[FirmarAlbaran] Canvas desde _sigPad._canvas')
      }
      
      // 2. Intentar desde _canvas directo
      if (!canvasElement && componentInstance._canvas) {
        canvasElement = componentInstance._canvas
        console.log('[FirmarAlbaran] Canvas desde _canvas')
      }
      
      // 3. Buscar en DOM
      if (!canvasElement) {
        const canvasInDom = document.querySelector('.sigCanvas') as HTMLCanvasElement
        if (canvasInDom) {
          canvasElement = canvasInDom
          console.log('[FirmarAlbaran] Canvas desde DOM')
        }
      }

      if (!canvasElement) {
        console.error('[FirmarAlbaran] No se encontró canvas:', {
          hasSigPad: !!componentInstance._sigPad,
          hasCanvas: !!componentInstance._canvas,
          instance: componentInstance
        })
        throw new Error('No se pudo acceder al canvas. Recarga la página e intenta de nuevo.')
      }

      const firma = canvasElement.toDataURL('image/png')
      await updateAlbaranFirma(albaranId, { nombre, dni, firma, observaciones })
      setFirmado(true)
    } catch (e: any) {
      console.error('[Firma] Error:', e)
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

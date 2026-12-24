"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Check, Eraser } from "lucide-react"
import { firmarPresupuestoReserva, estadoFirmaPresupuestoReserva } from "@/app/actions/reservas-actions"

export default function FirmarPresupuestoReservaPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const reservaId = params.id
  const sigCanvas = useRef<SignatureCanvas>(null)
  const [nombre, setNombre] = useState("")
  const [dni, setDni] = useState("")
  const [observaciones, setObservaciones] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [firmado, setFirmado] = useState(false)
  // Estado del enlace: un presupuesto ya firmado no se puede volver a abrir
  const [estadoEnlace, setEstadoEnlace] = useState<"cargando" | "disponible" | "firmado" | "no_existe">("cargando")

  useEffect(() => {
    estadoFirmaPresupuestoReserva(params.id)
      .then((r) => setEstadoEnlace(!r.existe ? "no_existe" : r.firmado ? "firmado" : "disponible"))
      .catch(() => setEstadoEnlace("disponible"))
  }, [params.id])

  const clearSignature = () => sigCanvas.current?.clear()

  const handleSave = async () => {
    if (!nombre || !dni) {
      alert("Por favor, rellena tu nombre y DNI.")
      return
    }
    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      alert("Por favor, firma el presupuesto.")
      return
    }
    setIsSaving(true)

    try {
      const componentInstance = sigCanvas.current as any
      
      let canvasElement: HTMLCanvasElement | null = null
      
      // Intentar obtener el canvas de diferentes formas
      if (componentInstance._sigPad && componentInstance._sigPad._canvas) {
        canvasElement = componentInstance._sigPad._canvas
      } else if (componentInstance._canvas) {
        canvasElement = componentInstance._canvas
      } else if (componentInstance.getCanvas) {
        canvasElement = componentInstance.getCanvas()
      } else if (componentInstance.getTrimmedCanvas) {
        canvasElement = componentInstance.getTrimmedCanvas()
      } else {
        const container = document.querySelector('.signature-canvas')
        if (container) {
          canvasElement = container.querySelector('canvas')
        }
      }

      if (!canvasElement) {
        throw new Error('No se pudo obtener el canvas de la firma')
      }

      const dataURL = canvasElement.toDataURL('image/png')
      
      const firmaJSON = JSON.stringify({
        firma: dataURL,
        nombre,
        dni,
        observaciones,
        fecha: new Date().toISOString()
      })

      const resultado = await firmarPresupuestoReserva(reservaId, firmaJSON)

      if (resultado.success) {
        setFirmado(true)
        alert("✅ Presupuesto firmado correctamente. Ahora se convertirá en pedido confirmado.")
        setTimeout(() => {
          window.close()
        }, 2000)
      } else if ((resultado as any).yaFirmado) {
        setEstadoEnlace("firmado")
      } else {
        alert("❌ Error al firmar: " + resultado.error)
      }
    } catch (error: any) {
      console.error('[FirmarPresupuesto] Error:', error)
      alert("Error al procesar la firma: " + error.message)
    } finally {
      setIsSaving(false)
    }
  }

  if (estadoEnlace === "cargando") {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4 text-gray-500">Cargando…</div>
  }

  if (!firmado && (estadoEnlace === "firmado" || estadoEnlace === "no_existe")) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">
              {estadoEnlace === "firmado" ? "Presupuesto ya firmado" : "Enlace no válido"}
            </CardTitle>
            <CardDescription>
              {estadoEnlace === "firmado"
                ? "Este presupuesto ya se firmó y el enlace ya no está disponible. Si necesitas una copia, pídela a Tranix."
                : "Este enlace de firma no existe o ya no está disponible."}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (firmado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
              <Check className="w-10 h-10 text-green-600" />
            </div>
            <CardTitle className="text-2xl text-green-600">¡Presupuesto Firmado!</CardTitle>
            <CardDescription>
              Tu firma se ha registrado correctamente. La reserva se ha convertido en pedido confirmado.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Firmar Presupuesto</CardTitle>
            <CardDescription>
              Reserva #{reservaId.substring(0, 8)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Datos del firmante */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Nombre completo <span className="text-red-500">*</span>
                </label>
                <Input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej: Juan Pérez García"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  DNI/NIF <span className="text-red-500">*</span>
                </label>
                <Input
                  value={dni}
                  onChange={(e) => setDni(e.target.value)}
                  placeholder="Ej: 12345678X"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Observaciones (opcional)
                </label>
                <Textarea
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Comentarios adicionales..."
                  rows={3}
                />
              </div>
            </div>

            {/* Canvas de firma */}
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Firma aquí <span className="text-red-500">*</span>
              </label>
              <div className="border-2 border-gray-300 rounded-lg overflow-hidden bg-white signature-canvas">
                <SignatureCanvas
                  ref={sigCanvas}
                  canvasProps={{
                    className: "w-full h-48 cursor-crosshair",
                  }}
                  backgroundColor="white"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearSignature}
                className="w-full"
              >
                <Eraser className="w-4 h-4 mr-2" />
                Borrar firma
              </Button>
            </div>

            {/* Botón de confirmación */}
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="w-full"
              size="lg"
            >
              {isSaving ? "Guardando..." : "Confirmar y Firmar Presupuesto"}
            </Button>

            <p className="text-xs text-gray-500 text-center">
              Al firmar este presupuesto, confirmas que has leído y aceptas las condiciones.
              La reserva se convertirá automáticamente en un pedido confirmado.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

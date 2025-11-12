"use client"

import { useParams, useRouter } from "next/navigation"
import { useRef, useState } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Check, Eraser, Camera, X, Upload } from "lucide-react"
import { updateAlbaranFirma } from "@/app/actions/albaranes-actions"
import Image from "next/image"

export default function FirmarAlbaranPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const albaranId = params.id
  const sigCanvas = useRef<SignatureCanvas>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [nombre, setNombre] = useState("")
  const [dni, setDni] = useState("")
  const [observaciones, setObservaciones] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [firmado, setFirmado] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const clearSignature = () => sigCanvas.current?.clear()

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      // Validar tamaño (máximo 5MB)
      if (file.size > 5 * 1024 * 1024) {
        alert("La imagen no puede superar 5MB")
        return
      }

      // Validar tipo
      if (!file.type.startsWith("image/")) {
        alert("El archivo debe ser una imagen")
        return
      }

      setPhoto(file)
      
      // Crear preview
      const reader = new FileReader()
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const removePhoto = () => {
    setPhoto(null)
    setPhotoPreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const uploadPhoto = async () => {
    if (!photo) return null

    setUploadingPhoto(true)
    try {
      const formData = new FormData()
      formData.append("photo", photo)

      const response = await fetch(`/api/albaranes/${albaranId}/foto`, {
        method: "POST",
        body: formData,
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Error al subir la foto")
      }

      const data = await response.json()
      return data.url
    } catch (error: any) {
      console.error("Error subiendo foto:", error)
      alert("Error al subir la foto: " + error.message)
      return null
    } finally {
      setUploadingPhoto(false)
    }
  }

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
      // Subir foto si existe
      if (photo) {
        await uploadPhoto()
      }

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

          {/* Sección de foto */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Foto de la entrega/recogida (opcional)</label>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="flex-1"
              >
                <Camera className="w-4 h-4 mr-2" />
                {photoPreview ? "Cambiar foto" : "Tomar/Subir foto"}
              </Button>
              {photoPreview && (
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  onClick={removePhoto}
                  disabled={uploadingPhoto}
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
            {photoPreview && (
              <div className="relative w-full h-48 rounded-md overflow-hidden border">
                <Image
                  src={photoPreview}
                  alt="Preview"
                  fill
                  className="object-contain"
                />
              </div>
            )}
            {photoPreview && (
              <p className="text-xs text-muted-foreground">
                Esta foto se guardará durante 4 meses y luego se eliminará automáticamente.
              </p>
            )}
          </div>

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
          <Button onClick={handleSave} disabled={!nombre || !dni || isSaving || uploadingPhoto} className="w-full">
            <Check className="w-4 h-4 mr-2" /> {isSaving ? "Guardando..." : uploadingPhoto ? "Subiendo foto..." : "Aceptar y firmar"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

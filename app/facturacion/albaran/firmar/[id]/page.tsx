"use client"

import { useParams, useRouter } from "next/navigation"
import { useRef, useState, useEffect } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Check, Eraser, Camera, X, Upload, ImageIcon, Video, Mail, Loader2, QrCode, Share2 } from "lucide-react"
import { updateAlbaranFirma } from "@/app/actions/albaranes-actions"
import Image from "next/image"

export default function FirmarAlbaranPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const albaranId = params.id
  const sigCanvas = useRef<SignatureCanvas>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [nombre, setNombre] = useState("")
  const [dni, setDni] = useState("")
  const [observaciones, setObservaciones] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [firmado, setFirmado] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [showCamera, setShowCamera] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)
  
  // Estado para envío de email
  const [enviarEmail, setEnviarEmail] = useState(false)
  const [emailCliente, setEmailCliente] = useState("")
  const [enviandoEmail, setEnviandoEmail] = useState(false)
  const [emailEnviado, setEmailEnviado] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  
  // Estado para QR
  const [qrDataUrl, setQrDataUrl] = useState<string>("")
  const [showQR, setShowQR] = useState(false)
  const [signUrl, setSignUrl] = useState<string>("")

  // Generar QR al cargar
  useEffect(() => {
    async function generateQR() {
      try {
        const QRCode = (await import("qrcode")).default
        const url = `${window.location.origin}/facturacion/albaran/firmar/${albaranId}`
        setSignUrl(url)
        const dataUrl = await QRCode.toDataURL(url, { width: 200, margin: 1 })
        setQrDataUrl(dataUrl)
      } catch (e) {
        console.error("Error generando QR:", e)
      }
    }
    generateQR()
  }, [albaranId])

  // Limpiar stream al desmontar
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop())
      }
    }
  }, [stream])

  const clearSignature = () => sigCanvas.current?.clear()

  // Abrir cámara nativa del navegador
  const openCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }, // Cámara trasera
        audio: false
      })
      setStream(mediaStream)
      setShowCamera(true)
      
      // Esperar a que el video esté listo
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream
        }
      }, 100)
    } catch (error: any) {
      console.error("Error accediendo a la cámara:", error)
      // Si falla el acceso a la cámara, usar el input nativo
      cameraInputRef.current?.click()
    }
  }

  // Capturar foto desde el stream de video
  const capturePhoto = () => {
    if (!videoRef.current || !stream) {
      console.error('[capturePhoto] No hay video o stream disponible')
      alert('Error: No se pudo acceder a la cámara. Intenta usar "Galería".')
      closeCamera()
      return
    }

    const video = videoRef.current
    const canvas = document.createElement("canvas")
    
    // Asegurarse de que el video tiene dimensiones válidas
    const videoWidth = video.videoWidth || 640
    const videoHeight = video.videoHeight || 480
    
    canvas.width = videoWidth
    canvas.height = videoHeight
    
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      console.error('[capturePhoto] No se pudo obtener contexto 2D')
      alert('Error al procesar la imagen. Intenta usar "Galería".')
      closeCamera()
      return
    }
    
    try {
      ctx.drawImage(video, 0, 0, videoWidth, videoHeight)
      
      // Usar toDataURL como método principal (más compatible con móviles)
      const dataUrl = canvas.toDataURL("image/jpeg", 0.8)
      
      if (!dataUrl || dataUrl === 'data:,') {
        throw new Error('Canvas vacío')
      }
      
      // Convertir dataURL a File
      const byteString = atob(dataUrl.split(',')[1])
      const mimeString = dataUrl.split(',')[0].split(':')[1].split(';')[0]
      const ab = new ArrayBuffer(byteString.length)
      const ia = new Uint8Array(ab)
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i)
      }
      const blob = new Blob([ab], { type: mimeString })
      const file = new File([blob], `foto-albaran-${Date.now()}.jpg`, { type: "image/jpeg" })
      
      setPhoto(file)
      setPhotoPreview(dataUrl)
      console.log('[capturePhoto] Foto capturada correctamente')
    } catch (error) {
      console.error('[capturePhoto] Error capturando foto:', error)
      alert('Error al capturar la foto. Por favor, usa "Galería" para seleccionar una imagen.')
    } finally {
      closeCamera()
    }
  }

  // Cerrar cámara
  const closeCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop())
      setStream(null)
    }
    setShowCamera(false)
  }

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
      // Subir foto si existe y obtener la URL
      let fotoUrl = null
      if (photo) {
        const uploadResult = await uploadPhoto()
        if (uploadResult) {
          fotoUrl = uploadResult
        }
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
      // Pasar la URL de la foto como array de strings si existe
      await updateAlbaranFirma(albaranId, { nombre, dni, firma, observaciones, fotos: fotoUrl ? [fotoUrl] : [] })
      setFirmado(true)
      // Enviar email si se ha marcado la opción
      if (enviarEmail && emailCliente) {
        await handleSendEmail()
      }
    } catch (e: any) {
      console.error('[Firma] Error:', e)
      alert(`Error al firmar: ${e.message || 'Por favor, inténtalo de nuevo.'}`)
    } finally {
      setIsSaving(false)
    }
  }

  // Función para enviar email con el PDF
  const handleSendEmail = async () => {
    if (!emailCliente) return
    
    setEnviandoEmail(true)
    setEmailError(null)
    
    try {
      const response = await fetch(`/api/albaranes/${albaranId}/send-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: emailCliente }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Error al enviar el email")
      }

      setEmailEnviado(true)
      console.log("[Email] Enviado correctamente:", data.emailId)
    } catch (error: any) {
      console.error("[Email] Error:", error)
      setEmailError(error.message || "Error al enviar el email")
    } finally {
      setEnviandoEmail(false)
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
            
            {/* Estado del envío de email */}
            {enviarEmail && emailCliente && (
              <div className="pt-2">
                {enviandoEmail && (
                  <div className="flex items-center justify-center gap-2 text-blue-600">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando PDF a {emailCliente}...</span>
                  </div>
                )}
                {emailEnviado && (
                  <div className="flex items-center justify-center gap-2 text-green-600">
                    <Mail className="w-4 h-4" />
                    <span>PDF enviado a {emailCliente}</span>
                  </div>
                )}
                {emailError && (
                  <div className="space-y-2">
                    <p className="text-red-600 text-sm">{emailError}</p>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleSendEmail}
                      disabled={enviandoEmail}
                    >
                      <Mail className="w-4 h-4 mr-2" />
                      Reintentar envío
                    </Button>
                  </div>
                )}
              </div>
            )}
            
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
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between w-full">
              <div>
                <CardTitle>Firmar Albarán</CardTitle>
                <CardDescription>Introduce tus datos y firma. Una vez aceptado, este documento quedará bloqueado.</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowQR(!showQR)}
                className="shrink-0"
              >
                <QrCode className="w-4 h-4 mr-1" />
                QR
              </Button>
            </div>
            {/* QR Code para firmar desde otro dispositivo */}
            {showQR && qrDataUrl && (
              <div className="mt-2 p-4 bg-muted rounded-lg">
                <div className="flex flex-col items-center gap-3">
                  <p className="text-sm text-muted-foreground text-center">
                    <Share2 className="w-4 h-4 inline mr-1" />
                    Escanea este QR para firmar desde otro dispositivo
                  </p>
                  <img src={qrDataUrl} alt="QR para firmar" className="bg-white p-2 rounded-lg shadow-sm" />
                  <div className="text-xs text-muted-foreground text-center break-all max-w-full">
                    {signUrl}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(signUrl)
                      alert("Enlace copiado al portapapeles")
                    }}
                  >
                    Copiar enlace
                  </Button>
                </div>
              </div>
            )}
          </div>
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
            
            {/* Vista de cámara */}
            {showCamera && (
              <div className="relative w-full rounded-md overflow-hidden border bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-64 object-cover"
                />
                <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-2">
                  <Button
                    type="button"
                    onClick={capturePhoto}
                    className="bg-white text-black hover:bg-gray-200"
                  >
                    <Camera className="w-5 h-5 mr-2" />
                    Capturar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={closeCamera}
                  >
                    <X className="w-5 h-5 mr-2" />
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {/* Botones de selección */}
            {!showCamera && !photoPreview && (
              <div className="flex flex-col sm:flex-row gap-2">
                {/* Input oculto para cámara (fallback móvil) */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                {/* Input oculto para galería */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="default"
                  onClick={openCamera}
                  disabled={uploadingPhoto}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  <Camera className="w-4 h-4 mr-2" />
                  Hacer foto
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="flex-1"
                >
                  <ImageIcon className="w-4 h-4 mr-2" />
                  Galería
                </Button>
              </div>
            )}

            {/* Preview de foto */}
            {photoPreview && !showCamera && (
              <>
                <div className="relative w-full h-48 rounded-md overflow-hidden border">
                  <Image
                    src={photoPreview}
                    alt="Preview"
                    fill
                    className="object-contain"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    onClick={removePhoto}
                    disabled={uploadingPhoto}
                    className="absolute top-2 right-2"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={openCamera}
                    disabled={uploadingPhoto}
                    className="flex-1"
                    size="sm"
                  >
                    <Camera className="w-4 h-4 mr-2" />
                    Nueva foto
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    className="flex-1"
                    size="sm"
                  >
                    <ImageIcon className="w-4 h-4 mr-2" />
                    Desde galería
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Esta foto se guardará durante 4 meses y luego se eliminará automáticamente.
                </p>
              </>
            )}
          </div>

          {/* Sección de envío por email */}
          <div className="space-y-3 p-4 bg-muted/30 rounded-lg border">
            <div className="flex items-center space-x-2">
              <Checkbox 
                id="enviarEmail" 
                checked={enviarEmail} 
                onCheckedChange={(checked) => setEnviarEmail(checked === true)}
              />
              <Label 
                htmlFor="enviarEmail" 
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  Enviar copia del albarán por email
                </div>
              </Label>
            </div>
            
            {enviarEmail && (
              <div className="space-y-2 pl-6">
                <Input
                  type="email"
                  placeholder="Email del cliente"
                  value={emailCliente}
                  onChange={(e) => setEmailCliente(e.target.value)}
                  className="max-w-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Se enviará una copia del albarán en PDF al email indicado.
                </p>
              </div>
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
          <Button onClick={handleSave} disabled={!nombre || !dni || isSaving || uploadingPhoto || (enviarEmail && !emailCliente)} className="w-full">
            <Check className="w-4 h-4 mr-2" /> {isSaving ? (enviarEmail ? "Firmando y enviando..." : "Guardando...") : uploadingPhoto ? "Subiendo foto..." : "Aceptar y firmar"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

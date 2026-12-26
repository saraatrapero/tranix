"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useRef, useState, useEffect } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Check, Eraser, Camera, X, Upload, ImageIcon, Video, Mail, Loader2, QrCode, Share2, AlertTriangle, Plus, Trash2 } from "lucide-react"
import { updateAlbaranFirma, getClienteEmailByAlbaran, getEstadoAlbaranFirma, generarEnlaceFirma, avisarConductorFirma } from "@/app/actions/albaranes-actions"
import { CodigoFirma } from "@/components/firma/codigo-firma"
import { EnviarCodigoFirma } from "@/components/firma/enviar-codigo-firma"
import Image from "next/image"

export default function FirmarAlbaranPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const albaranId = params.id
  const searchParams = useSearchParams()
  const tokenFirma = searchParams.get("t") || ""
  const [enlaceInvalido, setEnlaceInvalido] = useState(false)
  const [caducado, setCaducado] = useState(false)
  // El cliente (sin sesión) necesita el código que recibió en el móvil para ver y firmar
  const [necesitaCodigo, setNecesitaCodigo] = useState(false)
  const esFaltaCodigo = (msg?: string) => /código/i.test(msg || "")
  const [avisoEstado, setAvisoEstado] = useState<"idle" | "enviando" | "enviado" | "error">("idle")
  const [avisoMsg, setAvisoMsg] = useState("")
  const sigCanvas = useRef<SignatureCanvas>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [nombre, setNombre] = useState("")
  const [dni, setDni] = useState("")
  const [observaciones, setObservaciones] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [firmado, setFirmado] = useState(false)
  const [consentimiento, setConsentimiento] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [showCamera, setShowCamera] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)
  
  // Estado para envío de email
  const [enviarEmail, setEnviarEmail] = useState(false)
  const [emailsCliente, setEmailsCliente] = useState<string[]>([])
  const [emailOriginal, setEmailOriginal] = useState<string>("")
  const [nombreCliente, setNombreCliente] = useState<string>("")
  const [nuevoEmail, setNuevoEmail] = useState("")
  const [cargandoEmail, setCargandoEmail] = useState(true)
  const [enviandoEmail, setEnviandoEmail] = useState(false)
  const [emailEnviado, setEmailEnviado] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  
  // Estado actual del albarán (al leer el QR) y sesión
  const [estadoAlb, setEstadoAlb] = useState<Awaited<ReturnType<typeof getEstadoAlbaranFirma>> | null>(null)
  const [logueado, setLogueado] = useState(false)

  useEffect(() => {
    getEstadoAlbaranFirma(albaranId, tokenFirma)
      .then((r) => {
        if (!r?.success && esFaltaCodigo(r?.error)) setNecesitaCodigo(true)
        setEstadoAlb(r)
        if (r?.success && !r.firmado && r.observaciones) setObservaciones((o) => o || r.observaciones || "")
      })
      .catch(() => {})
  }, [albaranId, tokenFirma])

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setLogueado(!!j?.authenticated))
      .catch(() => {})
  }, [])

  // Estado para QR
  const [qrDataUrl, setQrDataUrl] = useState<string>("")
  const [showQR, setShowQR] = useState(false)
  const [signUrl, setSignUrl] = useState<string>("")

  // Generar QR con un enlace nuevo (dura 10 minutos)
  const generateQR = async () => {
    try {
      const r = await generarEnlaceFirma(albaranId, tokenFirma)
      if (!r.success || !r.token) return
      const QRCode = (await import("qrcode")).default
      const url = `${window.location.origin}/facturacion/albaran/firmar/${albaranId}?t=${encodeURIComponent(r.token)}`
      setSignUrl(url)
      setQrDataUrl(await QRCode.toDataURL(url, { width: 200, margin: 1 }))
    } catch (e) {
      console.error("Error generando QR:", e)
    }
  }
  useEffect(() => {
    generateQR()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [albaranId, tokenFirma])

  // Cargar email del cliente al iniciar
  useEffect(() => {
    async function loadClienteEmail() {
      setCargandoEmail(true)
      try {
        const result = await getClienteEmailByAlbaran(albaranId, tokenFirma)
        if (!result.success && esFaltaCodigo(result.error)) setNecesitaCodigo(true)
        else if (!result.success && result.error === "Enlace de firma caducado") setCaducado(true)
        else if (!result.success && result.error === "Enlace de firma no válido") {
          setEnlaceInvalido(true)
        }
        if (result.success) {
          if (result.email) {
            setEmailsCliente([result.email])
            setEmailOriginal(result.email)
          }
          if (result.nombreCliente) {
            setNombreCliente(result.nombreCliente)
          }
        }
      } catch (e) {
        console.error("Error cargando email del cliente:", e)
      } finally {
        setCargandoEmail(false)
      }
    }
    loadClienteEmail()
  }, [albaranId, tokenFirma])

  // Limpiar stream al desmontar
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop())
      }
    }
  }, [stream])

  const clearSignature = () => sigCanvas.current?.clear()

  // Los navegadores solo dejan cerrar ventanas abiertas por un enlace propio: si no se puede, se vuelve atrás o se muestra una página en blanco
  const cerrarVentana = () => {
    window.close()
    setTimeout(() => {
      if (logueado) router.push("/servicios")
      else window.location.replace("about:blank")
    }, 250)
  }

  // Funciones para gestionar emails
  const addEmail = () => {
    if (nuevoEmail && nuevoEmail.includes('@') && !emailsCliente.includes(nuevoEmail)) {
      setEmailsCliente([...emailsCliente, nuevoEmail])
      setNuevoEmail("")
    }
  }

  const removeEmail = (index: number) => {
    setEmailsCliente(emailsCliente.filter((_, i) => i !== index))
  }

  const updateEmail = (index: number, value: string) => {
    const newEmails = [...emailsCliente]
    newEmails[index] = value
    setEmailsCliente(newEmails)
  }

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
      avisar('Error: No se pudo acceder a la cámara. Intenta usar "Galería".')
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
      avisar('Error al procesar la imagen. Intenta usar "Galería".')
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
      logger.log('[capturePhoto] Foto capturada correctamente')
    } catch (error) {
      console.error('[capturePhoto] Error capturando foto:', error)
      avisar('Error al capturar la foto. Por favor, usa "Galería" para seleccionar una imagen.')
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
        avisar("La imagen no puede superar 5MB")
        return
      }

      // Validar tipo
      if (!file.type.startsWith("image/")) {
        avisar("El archivo debe ser una imagen")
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
        headers: { "x-firma-token": tokenFirma },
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
      avisar("Error al subir la foto: " + error.message)
      return null
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSave = async () => {
    if (!nombre || !dni) {
      avisar("Por favor, rellena tu nombre y DNI.")
      return
    }
    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      avisar("Por favor, firma el albarán.")
      return
    }
    setIsSaving(true)

    try {
      // Subir foto si existe y obtener la URL
      let fotoUrl: string | null = estadoAlb?.fotos?.[0] || null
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
        logger.log('[FirmarAlbaran] Canvas desde _sigPad._canvas')
      }
      // 2. Intentar desde _canvas directo
      if (!canvasElement && componentInstance._canvas) {
        canvasElement = componentInstance._canvas
        logger.log('[FirmarAlbaran] Canvas desde _canvas')
      }
      // 3. Buscar en DOM
      if (!canvasElement) {
        const canvasInDom = document.querySelector('.sigCanvas') as HTMLCanvasElement
        if (canvasInDom) {
          canvasElement = canvasInDom
          logger.log('[FirmarAlbaran] Canvas desde DOM')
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
      await updateAlbaranFirma(albaranId, { nombre, dni, firma, observaciones, fotos: fotoUrl ? [fotoUrl] : [], consentimiento }, tokenFirma)
      setFirmado(true)
      // Enviar email si se ha marcado la opción
      if (enviarEmail && emailsCliente.length > 0) {
        await handleSendEmail()
      }
    } catch (e: any) {
      console.error('[Firma] Error:', e)
      if (esFaltaCodigo(e?.message)) {
        setNecesitaCodigo(true)
        return
      }
      if (/caducado/i.test(e?.message || "")) {
        setCaducado(true)
        return
      }
      avisar(`Error al firmar: ${e.message || 'Por favor, inténtalo de nuevo.'}`)
    } finally {
      setIsSaving(false)
    }
  }

  // Función para enviar email con el PDF
  const handleSendEmail = async () => {
    if (emailsCliente.length === 0) return
    
    setEnviandoEmail(true)
    setEmailError(null)
    
    try {
      // Enviar a todos los emails
      const results = await Promise.all(
        emailsCliente.map(async (email) => {
          const response = await fetch(`/api/albaranes/${albaranId}/send-email`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-firma-token": tokenFirma,
            },
            body: JSON.stringify({ email }),
          })
          return { email, response }
        })
      )

      const failures = results.filter(r => !r.response.ok)
      
      if (failures.length > 0) {
        throw new Error(`Error al enviar a: ${failures.map(f => f.email).join(", ")}`)
      }

      setEmailEnviado(true)
      logger.log("[Email] Enviado correctamente a:", emailsCliente.join(", "))
    } catch (error: any) {
      console.error("[Email] Error:", error)
      setEmailError(error.message || "Error al enviar el email")
    } finally {
      setEnviandoEmail(false)
    }
  }

  if (necesitaCodigo && !firmado) {
    return <CodigoFirma documento="albaran" refId={albaranId} token={tokenFirma} titulo="Firmar albarán" onCorrecto={() => window.location.reload()} />
  }

  if (caducado) {
    const avisar = async () => {
      setAvisoEstado("enviando")
      const r = await avisarConductorFirma(albaranId, tokenFirma).catch(() => ({ success: false, error: "No se pudo avisar" }))
      setAvisoEstado(r.success ? "enviado" : "error")
      setAvisoMsg(r.success ? "" : r.error || "No se pudo avisar")
    }
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>El enlace ha caducado</CardTitle>
            <CardDescription>
              Por seguridad, los enlaces de firma duran 10 minutos. Pide un enlace nuevo al conductor para poder firmar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {avisoEstado === "enviado" ? (
              <p className="text-sm text-green-700">Hemos avisado al conductor de que quieres firmar otra vez. Te enviará un enlace nuevo.</p>
            ) : (
              <Button onClick={avisar} disabled={avisoEstado === "enviando"} className="w-full">
                {avisoEstado === "enviando" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Avisar al conductor
              </Button>
            )}
            {avisoEstado === "error" && <p className="text-sm text-red-600">{avisoMsg}</p>}
            <Button variant="outline" className="w-full" onClick={() => cerrarVentana()}>Cerrar</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (enlaceInvalido) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Enlace de firma no válido</CardTitle>
            <CardDescription>
              Este enlace es incorrecto o está incompleto. Pide un enlace o un código QR nuevo a quien te envió el albarán.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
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
            {enviarEmail && emailsCliente.length > 0 && (
              <div className="pt-2">
                {enviandoEmail && (
                  <div className="flex items-center justify-center gap-2 text-blue-600">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando PDF a {emailsCliente.length} destinatario(s)...</span>
                  </div>
                )}
                {emailEnviado && (
                  <div className="flex items-center justify-center gap-2 text-green-600">
                    <Mail className="w-4 h-4" />
                    <span>PDF enviado a {emailsCliente.join(", ")}</span>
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
            
            {logueado ? (
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <Button onClick={() => router.push("/servicios")}>Volver a mis servicios</Button>
                <Button variant="outline" onClick={() => router.back()}>Atrás</Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => cerrarVentana()}>Cerrar</Button>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // Albarán ya firmado: se muestra su estado actual (con firmante, observaciones y fotos)
  if (estadoAlb?.success && estadoAlb.firmado) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <CardTitle>Albarán {estadoAlb.numero} · ya firmado</CardTitle>
            <CardDescription className="capitalize">
              {estadoAlb.tipo} · {estadoAlb.estado}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2 text-green-700">
              <Check className="w-5 h-5" />
              <span>Firmado{estadoAlb.firmante ? ` por ${estadoAlb.firmante}` : ""}{estadoAlb.fechaHora ? ` el ${estadoAlb.fechaHora}` : ""}</span>
            </div>
            {estadoAlb.observaciones && (
              <div>
                <p className="text-sm font-medium">Observaciones</p>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{estadoAlb.observaciones}</p>
              </div>
            )}
            {(estadoAlb.fotos?.length ?? 0) > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Foto de la entrega</p>
                {estadoAlb.fotos?.map((u) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={u} src={u} alt="Foto de la entrega" className="w-full rounded-md border" />
                ))}
              </div>
            )}
            {logueado ? (
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button onClick={() => router.push("/servicios")}>Volver a mis servicios</Button>
                <Button variant="outline" onClick={() => router.back()}>Atrás</Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => cerrarVentana()}>Cerrar</Button>
            )}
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
                      avisar("Enlace copiado al portapapeles")
                    }}
                  >
                    Copiar enlace
                  </Button>
                </div>
              </div>
            )}
            {/* Personal: enviar al cliente el código para abrir el enlace en su móvil */}
            {logueado && (
              <div className="mt-2">
                <EnviarCodigoFirma documento="albaran" refId={albaranId} texto="Enviar enlace y código al cliente por WhatsApp" />
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button asChild variant="outline" className="w-full">
            <a href={`/api/firma-documento/albaran/${albaranId}${tokenFirma ? `?t=${encodeURIComponent(tokenFirma)}` : ""}`} target="_blank" rel="noopener noreferrer">
              Ver el albarán (PDF)
            </a>
          </Button>
          <Input placeholder="Nombre completo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Input placeholder="DNI / NIF" value={dni} onChange={(e) => setDni(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {["Todo correcto", "Falta material", "Material dañado"].map((op) => {
              const activo = observaciones.split("\n").includes(op)
              return (
                <Button
                  key={op}
                  type="button"
                  size="sm"
                  variant={activo ? "default" : "outline"}
                  onClick={() => {
                    const lineas = observaciones.split("\n").filter((l) => l.trim() !== "")
                    setObservaciones((activo ? lineas.filter((l) => l !== op) : [op, ...lineas]).join("\n"))
                  }}
                >
                  {activo && <Check className="w-3 h-3 mr-1" />}
                  {op}
                </Button>
              )
            })}
          </div>
          <Textarea
            placeholder="Observaciones (opcional)"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            rows={3}
          />
          {(estadoAlb?.fotos?.length ?? 0) > 0 && !photoPreview && (
            <div className="space-y-1">
              <p className="text-sm font-medium">Foto ya adjunta</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={estadoAlb?.fotos?.[0]} alt="Foto adjunta" className="w-full max-h-64 object-contain rounded-md border" />
            </div>
          )}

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
                  Esta foto se guardará junto al albarán.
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
                disabled={cargandoEmail}
              />
              <Label 
                htmlFor="enviarEmail" 
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  Enviar copia del albarán al cliente
                </div>
              </Label>
            </div>
            
            {enviarEmail && (
              <div className="space-y-3 pl-6">
                {/* Advertencia */}
                <Alert className="bg-amber-50 border-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-800">
                    Se enviará copia del albarán firmado a {nombreCliente ? <strong>{nombreCliente}</strong> : "el cliente"}
                  </AlertDescription>
                </Alert>

                {/* Lista de emails */}
                <div className="space-y-2">
                  <Label className="text-sm text-muted-foreground">Correos de envío:</Label>
                  
                  {cargandoEmail ? (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-sm">Cargando email del cliente...</span>
                    </div>
                  ) : (
                    <>
                      {/* Emails existentes */}
                      {emailsCliente.map((email, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <Input
                            type="email"
                            value={email}
                            onChange={(e) => updateEmail(index, e.target.value)}
                            className="flex-1"
                            placeholder="correo@ejemplo.com"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeEmail(index)}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}

                      {/* Añadir nuevo email */}
                      <div className="flex items-center gap-2">
                        <Input
                          type="email"
                          value={nuevoEmail}
                          onChange={(e) => setNuevoEmail(e.target.value)}
                          className="flex-1"
                          placeholder="Añadir otro correo..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              addEmail()
                            }
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={addEmail}
                          disabled={!nuevoEmail || !nuevoEmail.includes('@')}
                        >
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>

                      {emailsCliente.length === 0 && (
                        <p className="text-xs text-amber-600">
                          No hay email registrado para este cliente. Añade uno manualmente.
                        </p>
                      )}
                    </>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  Se enviará una copia del albarán en PDF a cada correo indicado.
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
          <label className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
            <Checkbox checked={consentimiento} onCheckedChange={(c) => setConsentimiento(c === true)} className="mt-0.5" />
            <span>
              Confirmo que los datos son correctos y acepto firmar este albarán electrónicamente. Se guardarán la fecha y hora, la dirección IP y el dispositivo como evidencia de la firma.
            </span>
          </label>
          <Button onClick={handleSave} disabled={!nombre || !dni || !consentimiento || isSaving || uploadingPhoto || (enviarEmail && emailsCliente.length === 0)} className="w-full">
            <Check className="w-4 h-4 mr-2" /> {isSaving ? (enviarEmail ? "Firmando y enviando..." : "Guardando...") : uploadingPhoto ? "Subiendo foto..." : "Aceptar y firmar"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

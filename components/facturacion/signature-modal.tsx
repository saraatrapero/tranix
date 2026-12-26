"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import { useState, useRef, useEffect } from "react"
import SignatureCanvas from "react-signature-canvas"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Eraser, Check, Camera, X, Image as ImageIcon, Mail, AlertTriangle, Plus, Trash2, Loader2 } from "lucide-react"
import { updateAlbaranFirma, getClienteEmailByAlbaran } from "@/app/actions/albaranes-actions"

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
  const [fotos, setFotos] = useState<string[]>([])
  const sigCanvas = useRef<SignatureCanvas>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Estado para envío de email
  const [enviarEmail, setEnviarEmail] = useState(false)
  const [emailsCliente, setEmailsCliente] = useState<string[]>([])
  const [nombreCliente, setNombreCliente] = useState<string>("")
  const [nuevoEmail, setNuevoEmail] = useState("")
  const [cargandoEmail, setCargandoEmail] = useState(false)

  // Cargar email del cliente cuando se abre el modal
  useEffect(() => {
    if (isOpen && albaranId) {
      loadClienteEmail()
    }
  }, [isOpen, albaranId])

  const loadClienteEmail = async () => {
    setCargandoEmail(true)
    try {
      const result = await getClienteEmailByAlbaran(albaranId)
      if (result.success) {
        if (result.email) {
          setEmailsCliente([result.email])
        } else {
          setEmailsCliente([])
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

  const clearSignature = () => sigCanvas.current?.clear()

  const handleCapturePhoto = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    Array.from(files).forEach((file) => {
      const reader = new FileReader()
      reader.onload = (event) => {
        const result = event.target?.result as string
        if (result) {
          setFotos((prev) => [...prev, result])
        }
      }
      reader.readAsDataURL(file)
    })
    
    // Limpiar input para permitir seleccionar la misma foto de nuevo
    e.target.value = ""
  }

  const removePhoto = (index: number) => {
    setFotos((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSave = async () => {
    if (!nombre || !dni) {
      avisar("Por favor, rellena tu nombre y DNI.")
      return
    }

    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      avisar("Por favor, firma el albarán con el ratón o el dedo.")
      return
    }

    setIsSaving(true)

    try {
      // Estrategia: acceder directamente al canvas interno a través de _sigPad
      const componentInstance = sigCanvas.current as any
      
      // El componente SignatureCanvas usa _sigPad internamente que contiene el canvas
      let canvasElement: HTMLCanvasElement | null = null
      
      // 1. Intentar obtener desde _sigPad (instancia interna de signature_pad)
      if (componentInstance._sigPad && componentInstance._sigPad._canvas) {
        canvasElement = componentInstance._sigPad._canvas
        logger.log('[SignatureModal] Canvas obtenido desde _sigPad._canvas')
      }
      
      // 2. Intentar obtener desde _canvas directo
      if (!canvasElement && componentInstance._canvas) {
        canvasElement = componentInstance._canvas
        logger.log('[SignatureModal] Canvas obtenido desde _canvas')
      }
      
      // 3. Buscar el elemento <canvas> en el DOM usando la clase
      if (!canvasElement) {
        const canvasInDom = document.querySelector('.sigCanvas') as HTMLCanvasElement
        if (canvasInDom) {
          canvasElement = canvasInDom
          logger.log('[SignatureModal] Canvas obtenido desde DOM querySelector')
        }
      }

      if (!canvasElement) {
        console.error('[SignatureModal] No se pudo encontrar canvas. Estructura:', {
          hasSigPad: !!componentInstance._sigPad,
          hasCanvas: !!componentInstance._canvas,
          sigPad: componentInstance._sigPad,
          instance: componentInstance
        })
        throw new Error('No se pudo acceder al canvas de firma. Por favor, recarga la página e intenta de nuevo.')
      }

      // Convertir canvas a imagen
      const signatureImageBase64 = canvasElement.toDataURL('image/png')

      await updateAlbaranFirma(albaranId, {
        nombre,
        dni,
        firma: signatureImageBase64,
        observaciones,
        fotos: fotos.length > 0 ? fotos : undefined,
      })

      // Enviar emails si está marcada la opción
      if (enviarEmail && emailsCliente.length > 0) {
        try {
          await Promise.all(
            emailsCliente.map(async (email) => {
              const response = await fetch(`/api/albaranes/${albaranId}/send-email`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
              })
              if (!response.ok) {
                console.error(`Error enviando email a ${email}`)
              }
            })
          )
        } catch (emailError) {
          console.error("[SignatureModal] Error enviando emails:", emailError)
        }
      }

      avisar(`Albarán firmado con éxito por ${nombre}.${enviarEmail && emailsCliente.length > 0 ? ` Se enviará copia a: ${emailsCliente.join(", ")}` : ""}`)
      onSignatureSave()
    } catch (error: any) {
      console.error('[v0] Error al guardar firma:', error)
      avisar(error.message || 'Error al guardar la firma. Por favor, inténtalo de nuevo.')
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

            {/* Sección de fotos */}
            <div className="border border-input rounded-lg overflow-hidden">
              <div className="p-2 bg-gray-50 flex justify-between items-center">
                <span className="text-sm font-medium text-gray-700">
                  <ImageIcon className="w-4 h-4 inline mr-1" />
                  Fotos de entrega (opcional)
                </span>
                <Button variant="outline" size="sm" onClick={handleCapturePhoto} type="button">
                  <Camera className="w-4 h-4 mr-1" /> Añadir foto
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
              {fotos.length > 0 ? (
                <div className="p-2 grid grid-cols-3 gap-2">
                  {fotos.map((foto, index) => (
                    <div key={index} className="relative group">
                      <img
                        src={foto}
                        alt={`Foto ${index + 1}`}
                        className="w-full h-20 object-cover rounded"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(index)}
                        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-gray-400 text-sm">
                  Pulsa "Añadir foto" para capturar imágenes de la entrega
                </div>
              )}
            </div>

            {/* Sección de envío por email */}
            <div className="space-y-3 p-3 bg-muted/30 rounded-lg border">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="enviarEmailModal" 
                  checked={enviarEmail} 
                  onCheckedChange={(checked) => setEnviarEmail(checked === true)}
                  disabled={cargandoEmail}
                />
                <Label 
                  htmlFor="enviarEmailModal" 
                  className="text-sm font-medium leading-none cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4" />
                    Enviar copia al cliente
                  </div>
                </Label>
              </div>
              
              {enviarEmail && (
                <div className="space-y-2 pl-6">
                  {/* Advertencia */}
                  <Alert className="bg-amber-50 border-amber-200 py-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <AlertDescription className="text-amber-800 text-xs">
                      Se enviará copia a {nombreCliente ? <strong>{nombreCliente}</strong> : "el cliente"}
                    </AlertDescription>
                  </Alert>

                  {/* Lista de emails */}
                  {cargandoEmail ? (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-xs">Cargando...</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {/* Emails existentes */}
                      {emailsCliente.map((email, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <Input
                            type="email"
                            value={email}
                            onChange={(e) => updateEmail(index, e.target.value)}
                            className="flex-1 h-8 text-sm"
                            placeholder="correo@ejemplo.com"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeEmail(index)}
                            className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}

                      {/* Añadir nuevo email */}
                      <div className="flex items-center gap-2">
                        <Input
                          type="email"
                          value={nuevoEmail}
                          onChange={(e) => setNuevoEmail(e.target.value)}
                          className="flex-1 h-8 text-sm"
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
                          className="h-8 w-8"
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>

                      {emailsCliente.length === 0 && (
                        <p className="text-xs text-amber-600">
                          No hay email del cliente. Añade uno.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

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

            <Button onClick={handleSave} disabled={!nombre || !dni || isSaving || (enviarEmail && emailsCliente.length === 0)} className="w-full">
              <Check className="w-4 h-4 mr-2" />
              {isSaving ? "Guardando..." : enviarEmail ? "Firmar y Enviar" : "Aceptar y Firmar Albarán"}
            </Button>
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}

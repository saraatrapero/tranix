"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, MessageCircle, KeyRound } from "lucide-react"
import { enviarCodigoFirma } from "@/app/actions/firma-codigo-actions"

/**
 * Botón para el personal: genera el código de firma y abre WhatsApp con el mensaje
 * (código + enlace) dirigido al móvil del cliente. Solo hay que pulsar «Enviar» en WhatsApp.
 */
export function EnviarCodigoFirma({
  documento,
  refId,
  texto = "Enviar código de firma por WhatsApp",
}: {
  documento: "albaran" | "presupuesto_pedido" | "presupuesto_reserva"
  refId: string
  texto?: string
}) {
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState("")
  const [pedirTelefono, setPedirTelefono] = useState(false)
  const [telefono, setTelefono] = useState("")
  const [hecho, setHecho] = useState<{ codigo: string; telefono: string; caduca: string; whatsappUrl: string } | null>(null)

  const enviar = async () => {
    setCargando(true)
    setError("")
    const r = await enviarCodigoFirma(documento, refId, pedirTelefono ? telefono : undefined)
    setCargando(false)
    if (!r.success) {
      setError(r.error || "No se pudo generar el código")
      if (/móvil válido/i.test(r.error || "")) setPedirTelefono(true)
      return
    }
    setHecho({ codigo: r.codigo!, telefono: r.telefono!, caduca: r.caduca!, whatsappUrl: r.whatsappUrl! })
    window.open(r.whatsappUrl, "_blank", "noopener,noreferrer")
  }

  return (
    <div className="space-y-2">
      {pedirTelefono && (
        <Input type="tel" inputMode="tel" placeholder="Móvil del cliente (ej. 600 000 000)" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
      )}
      <Button type="button" variant="outline" onClick={enviar} disabled={cargando || (pedirTelefono && !telefono.trim())}>
        {cargando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageCircle className="mr-2 h-4 w-4" />}
        {hecho ? "Enviar un código nuevo" : texto}
      </Button>
      {hecho && (
        <p className="text-sm text-muted-foreground flex items-start gap-1">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Código <strong className="font-mono">{hecho.codigo}</strong> preparado para el móvil {hecho.telefono}. Válido hasta el{" "}
            {new Date(hecho.caduca).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Si WhatsApp no se ha
            abierto,{" "}
            <a className="underline" href={hecho.whatsappUrl} target="_blank" rel="noopener noreferrer">
              ábrelo aquí
            </a>
            .
          </span>
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

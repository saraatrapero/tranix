"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, ShieldCheck } from "lucide-react"
import { comprobarCodigoFirmaCliente } from "@/app/actions/firma-codigo-actions"

/** Pantalla pública: el cliente escribe el código de 6 cifras que recibió en el móvil. */
export function CodigoFirma({
  documento,
  refId,
  token,
  titulo,
  onCorrecto,
}: {
  documento: "albaran" | "presupuesto_pedido" | "presupuesto_reserva"
  refId: string
  token?: string
  titulo: string
  onCorrecto: () => void
}) {
  const [codigo, setCodigo] = useState("")
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState("")

  const comprobar = async (e: React.FormEvent) => {
    e.preventDefault()
    setCargando(true)
    setError("")
    const r = await comprobarCodigoFirmaCliente(documento, refId, codigo, token).catch(() => ({ success: false, error: "No se pudo comprobar el código" }))
    setCargando(false)
    if (r.success) onCorrecto()
    else setError(r.error || "Código incorrecto")
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
            <ShieldCheck className="h-6 w-6 text-blue-700" />
          </div>
          <CardTitle>{titulo}</CardTitle>
          <CardDescription>
            Por seguridad, para ver y firmar este documento escribe el código de 6 cifras que te hemos enviado por WhatsApp al móvil.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={comprobar} className="space-y-3">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              placeholder="000000"
              className="text-center text-2xl tracking-[0.5em] font-mono"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
              autoFocus
            />
            <Button type="submit" className="w-full" disabled={cargando || codigo.length !== 6}>
              {cargando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Continuar
            </Button>
            {error && <p className="text-sm text-red-600 text-center">{error}</p>}
            <p className="text-xs text-muted-foreground text-center">¿No te ha llegado? Pide a Tranix que te envíe un código nuevo.</p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

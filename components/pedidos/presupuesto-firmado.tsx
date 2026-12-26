"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FileSignature, FileDown, Lock, ShieldCheck } from "lucide-react"
import { EnviarCodigoFirma } from "@/components/firma/enviar-codigo-firma"
import { getFirmaPresupuestoPedido } from "@/app/actions/pedidos-actions"

interface DatosFirma {
  firma?: string
  nombre?: string
  dni?: string
  observaciones?: string
  fecha?: string
}

/** Lee la firma guardada por la página pública de firma (JSON en pedidos.firma_cliente). */
function leerFirma(valor: unknown): DatosFirma | null {
  if (!valor) return null
  try {
    const d = typeof valor === "string" ? JSON.parse(valor) : valor
    return d && typeof d === "object" ? (d as DatosFirma) : null
  } catch {
    return null
  }
}

const fechaHora = (s?: string | null) =>
  s ? new Date(s).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""

/**
 * Apartado «Presupuesto firmado» del detalle del pedido: quién firmó, cuándo, la imagen de la firma
 * y el PDF firmado. Solo lo ven los administradores (y no se puede editar); el resto ve solo que está firmado.
 * No muestra nada si el presupuesto no se ha firmado.
 */
export function PresupuestoFirmado({ pedidoId }: { pedidoId: string }) {
  const [estado, setEstado] = useState<{ esAdmin: boolean; firmado: boolean; fecha_firma: string | null; firma_cliente: unknown } | null>(null)

  useEffect(() => {
    getFirmaPresupuestoPedido(pedidoId).then((r: any) => {
      if (r?.success) setEstado({ esAdmin: r.esAdmin, firmado: r.firmado, fecha_firma: r.fecha_firma, firma_cliente: r.firma_cliente })
    })
  }, [pedidoId])

  if (!estado) return null
  if (!estado.firmado) {
    // Sin firmar: enviar al cliente el enlace con el código de un solo uso para leerlo y firmarlo
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSignature className="h-5 w-5" />
            Firma del presupuesto
          </CardTitle>
          <CardDescription>
            El cliente recibe por WhatsApp el enlace y un código de 6 cifras. Sin el código nadie puede ver ni firmar el presupuesto.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EnviarCodigoFirma documento="presupuesto_pedido" refId={pedidoId} />
        </CardContent>
      </Card>
    )
  }
  const fechaFirma = estado.fecha_firma

  if (!estado.esAdmin) {
    return (
      <Card className="border-green-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSignature className="h-5 w-5 text-green-700" />
            Presupuesto firmado
            <Badge className="bg-green-600 hover:bg-green-600 text-white">Aceptado</Badge>
          </CardTitle>
          <CardDescription className="flex items-center gap-1">
            <Lock className="h-3 w-3" /> Firmado el {fechaHora(fechaFirma)}. Solo los administradores pueden ver la firma y el PDF firmado.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const d = leerFirma(estado.firma_cliente)
  // Solo se muestra una imagen PNG/JPEG incrustada (la que genera la página de firma)
  const imagen = typeof d?.firma === "string" && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d.firma) ? d.firma : null

  return (
    <Card className="border-green-300">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileSignature className="h-5 w-5 text-green-700" />
          Presupuesto firmado
          <Badge className="bg-green-600 hover:bg-green-600 text-white">Aceptado</Badge>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <Lock className="h-3 w-3" /> Firmado por el cliente desde el enlace o el QR. Solo lectura: la firma no se puede modificar.
          </span>
          <span className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <a href={`/api/pedidos/${pedidoId}/presupuesto`} target="_blank" rel="noopener noreferrer">
                <FileDown className="mr-2 h-4 w-4" /> PDF firmado
              </a>
            </Button>
            <Button asChild size="sm" variant="outline">
              <a href={`/api/pedidos/${pedidoId}/informe-firma-presupuesto`} target="_blank" rel="noopener noreferrer">
                <ShieldCheck className="mr-2 h-4 w-4" /> Informe de firma
              </a>
            </Button>
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-[1fr_auto]">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Fecha</dt>
          <dd>{fechaHora(fechaFirma || d?.fecha) || "—"}</dd>
          <dt className="text-muted-foreground">Nombre</dt>
          <dd>{d?.nombre || "—"}</dd>
          <dt className="text-muted-foreground">DNI/NIF</dt>
          <dd>{d?.dni || "—"}</dd>
          {d?.observaciones && (
            <>
              <dt className="text-muted-foreground">Observaciones</dt>
              <dd className="whitespace-pre-wrap">{d.observaciones}</dd>
            </>
          )}
        </dl>
        {imagen ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imagen} alt={`Firma de ${d?.nombre || "el cliente"}`} className="max-h-32 w-auto rounded border bg-white p-2" />
        ) : (
          <p className="text-sm text-muted-foreground">Sin imagen de firma</p>
        )}
      </CardContent>
    </Card>
  )
}

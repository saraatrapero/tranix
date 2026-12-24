"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FileSignature } from "lucide-react"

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
 * Apartado «Presupuesto firmado» del detalle del pedido: quién firmó, cuándo y la imagen de la firma.
 * No muestra nada si el presupuesto no se ha firmado.
 */
export function PresupuestoFirmado({ firmaCliente, fechaFirma }: { firmaCliente?: unknown; fechaFirma?: string | null }) {
  const d = leerFirma(firmaCliente)
  if (!d && !fechaFirma) return null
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
        <CardDescription>Firmado por el cliente desde el enlace o el código QR del presupuesto</CardDescription>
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

"use client"

import { useCallback, useState } from "react"
import { Button } from "@/components/ui/button"
import { MessageCircle, QrCode } from "lucide-react"
import { EscanerQR, idUnidadDeQR } from "@/components/unidades/escaner-qr"
import { getUnidadesDeAlbaran, registrarUnidadEnAlbaran } from "@/app/actions/unidades-qr-actions"
import type { Servicio } from "@/app/actions/servicios-actions"

/** Móvil a formato de WhatsApp (34XXXXXXXXX). */
function telWhatsApp(t: string): string | null {
  let n = String(t || "").replace(/[^\d+]/g, "")
  if (n.startsWith("+")) n = n.slice(1)
  else if (n.startsWith("00")) n = n.slice(2)
  if (/^[6789]\d{8}$/.test(n)) n = "34" + n
  return /^\d{9,15}$/.test(n) ? n : null
}

/**
 * Acciones del conductor en un servicio:
 * - escanear las etiquetas QR de las unidades que entrega o recoge,
 * - avisar al cliente por WhatsApp (de camino / servicio terminado).
 */
export function AccionesServicio({ s }: { s: Servicio }) {
  const [escaneando, setEscaneando] = useState(false)
  const [leidas, setLeidas] = useState<{ codigo: string; articulo: string; accion: string }[] | null>(null)
  const [mensaje, setMensaje] = useState("")

  const abrir = async () => {
    setMensaje("")
    setLeidas(await getUnidadesDeAlbaran(s.id))
    setEscaneando(true)
  }

  const alLeer = useCallback(
    async (texto: string) => {
      const id = idUnidadDeQR(texto)
      if (!id) return setMensaje("Ese QR no es una etiqueta de Tranix.")
      const r = await registrarUnidadEnAlbaran(s.id, id)
      if (!r.success) return setMensaje(r.error || "No se pudo registrar")
      setMensaje(`✓ ${r.codigo} ${r.repetida ? "ya estaba registrada" : r.accion === "recogida" ? "recogida" : "entregada"}`)
      setLeidas(await getUnidadesDeAlbaran(s.id))
    },
    [s.id],
  )

  const tel = telWhatsApp(s.telefono)
  const que = s.tipo === "recogida" ? "la recogida" : s.tipo === "limpieza" ? "la limpieza" : "la entrega"
  const wa = (texto: string) => `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={abrir}>
        <QrCode className="mr-1 h-3.5 w-3.5" /> Escanear unidades
      </Button>
      {tel && (
        <>
          <Button asChild size="sm" variant="outline" className="h-8 text-xs">
            <a href={wa(`Hola, somos Tranix. Vamos de camino para ${que}${s.direccion ? ` en ${s.direccion}` : ""}. Llegaremos en unos 15 minutos.`)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-1 h-3.5 w-3.5" /> Avisar: de camino
            </a>
          </Button>
          <Button asChild size="sm" variant="outline" className="h-8 text-xs">
            <a
              href={wa(`Hola, somos Tranix. Hemos terminado ${que}${s.direccion ? ` en ${s.direccion}` : ""}${s.numeroAlbaran ? ` (albarán ${s.numeroAlbaran})` : ""}. ¡Gracias!`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle className="mr-1 h-3.5 w-3.5" /> Avisar: terminado
            </a>
          </Button>
        </>
      )}
      {escaneando && (
        <>
          <EscanerQR titulo={`Escanear unidades · ${s.cliente}`} onCodigo={alLeer} onCerrar={() => setEscaneando(false)} />
          <div className="fixed inset-x-0 bottom-0 z-[60] max-h-[35vh] overflow-auto bg-white p-3 text-sm shadow-2xl">
            {mensaje && <p className="mb-1 font-medium">{mensaje}</p>}
            <p className="text-xs text-gray-500">
              {leidas?.length ? `${leidas.length} unidades registradas:` : "Aún no hay unidades registradas en este servicio."}
            </p>
            <p className="font-mono text-xs">{leidas?.map((l) => l.codigo).join(" · ")}</p>
          </div>
        </>
      )}
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"
import { Button } from "@/components/ui/button"
import { Loader2, Printer } from "lucide-react"
import { getUnidadesParaEtiquetas, type UnidadQR } from "@/app/actions/unidades-qr-actions"

/** Hoja de etiquetas QR (A4, 3 × 8) de las unidades de un artículo o de todas. */
export function EtiquetasQR({ articuloInicial }: { articuloInicial: string }) {
  const [articulo, setArticulo] = useState(articuloInicial)
  const [articulos, setArticulos] = useState<{ id: string; nombre: string }[]>([])
  const [unidades, setUnidades] = useState<(UnidadQR & { qr: string })[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    getUnidadesParaEtiquetas().then((r) => setArticulos(r.articulos))
  }, [])

  useEffect(() => {
    setCargando(true)
    getUnidadesParaEtiquetas(articulo || undefined).then(async (r) => {
      if (!r.success) {
        setError(r.error || "No se pudieron cargar las unidades")
        setCargando(false)
        return
      }
      const base = window.location.origin
      const conQr = await Promise.all(
        r.unidades.map(async (u) => ({ ...u, qr: await QRCode.toDataURL(`${base}/u/${u.id}`, { width: 240, margin: 1, errorCorrectionLevel: "M" }) })),
      )
      setUnidades(conQr)
      setError("")
      setCargando(false)
    })
  }, [articulo])

  return (
    <div className="space-y-4">
      <style>{`@media print {
        aside, header, .no-imprimir { display: none !important; }
        main { padding: 0 !important; }
        .hoja-etiquetas { gap: 0 !important; }
        .etiqueta { break-inside: avoid; border: 1px dashed #bbb !important; height: 36mm; }
        @page { size: A4; margin: 8mm; }
      }`}</style>
      <div className="no-imprimir flex flex-wrap items-center gap-3">
        <select className="rounded-md border bg-background px-3 py-2 text-sm" value={articulo} onChange={(e) => setArticulo(e.target.value)}>
          <option value="">Todos los artículos con unidades</option>
          {articulos.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>
        <Button onClick={() => window.print()} disabled={cargando || unidades.length === 0}>
          <Printer className="mr-2 h-4 w-4" /> Imprimir {unidades.length} etiquetas
        </Button>
        <span className="text-sm text-muted-foreground">Consejo: imprime en papel adhesivo y protégelas con cinta transparente si van a la intemperie.</span>
      </div>
      {error && <p className="text-red-600">{error}</p>}
      {cargando ? (
        <p className="no-imprimir flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Preparando etiquetas…
        </p>
      ) : unidades.length === 0 ? (
        <p className="text-muted-foreground">No hay unidades numeradas. Crea las unidades del artículo (por ejemplo CASETA-1, CASETA-2…) en Artículos.</p>
      ) : (
        <div className="hoja-etiquetas grid grid-cols-3 gap-2">
          {unidades.map((u) => (
            <div key={u.id} className="etiqueta flex items-center gap-2 rounded border p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.qr} alt={`QR ${u.codigo}`} className="h-24 w-24 shrink-0" />
              <div className="min-w-0">
                <p className="font-mono text-base font-bold leading-tight">{u.codigo}</p>
                <p className="text-xs leading-tight">{u.articulo}</p>
                <p className="mt-1 text-[10px] text-gray-500">TRANIX · escanear al entregar y recoger</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

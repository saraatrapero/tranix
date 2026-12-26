import { PaginaModulo } from "@/components/pagina-modulo"
import { EtiquetasQR } from "@/components/unidades/etiquetas-qr"

export const dynamic = "force-dynamic"

export default async function EtiquetasPage({ searchParams }: { searchParams: Promise<{ articulo?: string }> }) {
  const { articulo } = await searchParams
  return (
    <PaginaModulo titulo="Etiquetas QR" descripcion="Imprime y pega una etiqueta en cada caseta, WC o valla. El conductor la escanea al entregar y al recoger.">
      <EtiquetasQR articuloInicial={articulo || ""} />
    </PaginaModulo>
  )
}

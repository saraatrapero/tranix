import { PaginaModulo } from "@/components/pagina-modulo"
import { FichaUnidadQR } from "@/components/unidades/ficha-unidad"

export const dynamic = "force-dynamic"

/** Página que abre el QR de una etiqueta (con la cámara del móvil). */
export default async function UnidadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <PaginaModulo titulo="Unidad" descripcion="Datos de la unidad y servicios de hoy en los que registrarla">
      <FichaUnidadQR id={id} />
    </PaginaModulo>
  )
}

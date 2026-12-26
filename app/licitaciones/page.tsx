import { PaginaModulo } from "@/components/pagina-modulo"
import { LicitacionesPanel } from "@/components/licitaciones/licitaciones-panel"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export default function LicitacionesPage() {
  return (
    <PaginaModulo
      titulo="Licitaciones"
      descripcion="Concursos públicos de tu material: qué piden, qué mejoras puntúan, qué penalizaciones hay y los documentos con tus datos ya puestos."
    >
      <LicitacionesPanel />
    </PaginaModulo>
  )
}

import { PaginaModulo } from "@/components/pagina-modulo"
import { IncidenciasPanel } from "@/components/incidencias/incidencias-panel"

export const dynamic = "force-dynamic"

export default function IncidenciasPage() {
  return (
    <PaginaModulo titulo="Devoluciones, incidencias y fianzas" descripcion="Registra daños, pérdidas y suciedad con fotos, cárgalos al cliente y controla las fianzas">
      <IncidenciasPanel />
    </PaginaModulo>
  )
}

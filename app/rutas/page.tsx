import { PaginaModulo } from "@/components/pagina-modulo"
import { RutasPanel } from "@/components/rutas/rutas-panel"

export const dynamic = "force-dynamic"

export default function RutasPage() {
  return (
    <PaginaModulo titulo="Rutas y conductores" descripcion="Entregas y recogidas del día ordenadas por proximidad, saliendo y volviendo a la sede">
      <RutasPanel />
    </PaginaModulo>
  )
}

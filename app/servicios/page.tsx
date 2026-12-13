import { PaginaModulo } from "@/components/pagina-modulo"
import { ServiciosPanel } from "@/components/servicios/servicios-panel"

export const dynamic = "force-dynamic"

export default function ServiciosPage() {
  return (
    <PaginaModulo titulo="Servicios" descripcion="Entregas y recogidas por periodo: realizadas, pendientes y futuras, y ruta óptima por conductor">
      <ServiciosPanel />
    </PaginaModulo>
  )
}

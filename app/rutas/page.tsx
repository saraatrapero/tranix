import { PaginaModulo } from "@/components/pagina-modulo"
import { AgenteRutasPanel } from "@/components/rutas/agente-rutas-panel"

export const dynamic = "force-dynamic"

export default function RutasPage() {
  return (
    <PaginaModulo titulo="Rutas y conductores" descripcion="Agente de rutas: orden óptimo, mejor hora de salida y reparto entre conductores según el día y el tráfico">
      <AgenteRutasPanel />
    </PaginaModulo>
  )
}

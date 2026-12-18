import { PaginaModulo } from "@/components/pagina-modulo"
import { FlotaPanel } from "@/components/flota/flota-panel"

export const dynamic = "force-dynamic"

export default function FlotaPage() {
  return (
    <PaginaModulo titulo="Flota GPS" descripcion="Mapa en vivo, seguimiento de pedidos, alertas, histórico de rutas y agentes de la flota">
      <FlotaPanel />
    </PaginaModulo>
  )
}

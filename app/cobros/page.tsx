import { PaginaModulo } from "@/components/pagina-modulo"
import { CobrosPanel } from "@/components/cobros/cobros-panel"

export const dynamic = "force-dynamic"

export default function CobrosPage() {
  return (
    <PaginaModulo titulo="Cobros y reclamaciones" descripcion="Facturas vencidas y por vencer por cliente, con recordatorios por email y WhatsApp">
      <CobrosPanel />
    </PaginaModulo>
  )
}

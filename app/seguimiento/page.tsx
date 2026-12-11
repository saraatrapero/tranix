import { PaginaModulo } from "@/components/pagina-modulo"
import { SeguimientoPanel } from "@/components/seguimiento/seguimiento-panel"

export const dynamic = "force-dynamic"

export default function SeguimientoPage() {
  return (
    <PaginaModulo titulo="Seguimiento comercial" descripcion="Presupuestos sin confirmar, con el mensaje de seguimiento redactado por la IA">
      <SeguimientoPanel />
    </PaginaModulo>
  )
}

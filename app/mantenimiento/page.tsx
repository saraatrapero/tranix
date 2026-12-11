import { PaginaModulo } from "@/components/pagina-modulo"
import { MantenimientoPanel } from "@/components/mantenimiento/mantenimiento-panel"

export const dynamic = "force-dynamic"

export default function MantenimientoPage() {
  return (
    <PaginaModulo titulo="Mantenimiento y limpieza" descripcion="Las unidades en revisión o reparación salen de Disponibilidad hasta que las finalizas">
      <MantenimientoPanel />
    </PaginaModulo>
  )
}

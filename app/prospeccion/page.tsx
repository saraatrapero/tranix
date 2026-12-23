import { PaginaModulo } from "@/components/pagina-modulo"
import { ProspeccionPanel } from "@/components/prospeccion/prospeccion-panel"

export const dynamic = "force-dynamic"

export default function ProspeccionPage() {
  return (
    <PaginaModulo
      titulo="Prospección"
      descripcion="Eventos y organizadores que pueden necesitar casetas, aseos portátiles, vallas o contenedores. Marca los que quieras y prepara el correo."
    >
      <ProspeccionPanel />
    </PaginaModulo>
  )
}

import { PaginaModulo } from "@/components/pagina-modulo"
import { FlotaPanel } from "@/components/flota/flota-panel"
import { getUsuarioActual } from "@/lib/auth-helpers"

export const dynamic = "force-dynamic"

export default async function FlotaPage() {
  const u = await getUsuarioActual()
  const admin = !!u && !!u.roles?.includes("admin")
  return (
    <PaginaModulo titulo="Flota GPS" descripcion="Mapa en vivo, seguimiento de pedidos, alertas, histórico de rutas y agentes de la flota">
      {admin ? <FlotaPanel /> : <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">La flota GPS es solo para administradores.</div>}
    </PaginaModulo>
  )
}

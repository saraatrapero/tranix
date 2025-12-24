import { Sidebar } from "@/components/sidebar"
import { FacturacionHeader } from "@/components/facturacion/facturacion-header"
import { FacturacionStats } from "@/components/facturacion/facturacion-stats"
import { FacturacionTabs } from "@/components/facturacion/facturacion-tabs"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { redirect } from "next/navigation"

export default async function FacturacionPage() {
  // Verificar permisos
  const usuario = await getUsuarioActual()
  
  if (!usuario) {
    redirect("/login-simple")
  }

  // Verificar si tiene acceso al módulo de facturación
  const esAdmin = usuario.roles?.includes("admin")
  const tienePermisoFacturacion = usuario.permisos?.facturacion?.puede_ver

  if (!esAdmin && !tienePermisoFacturacion) {
    redirect("/")
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <FacturacionHeader />
          <FacturacionStats />
          <FacturacionTabs />
        </main>
      </div>
    </div>
  )
}

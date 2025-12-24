import { Sidebar } from "@/components/sidebar"
import { ConductoresPanel } from "@/components/conductores/conductores-panel"
import { getUsuarioActual } from "@/lib/auth-helpers"
import { redirect } from "next/navigation"

export default async function ConductoresPage() {
  // Verificar permisos - solo admin puede ver esta página
  const usuario = await getUsuarioActual()
  
  if (!usuario) {
    redirect("/login-simple")
  }

  const esAdmin = usuario.roles?.includes("admin")
  if (!esAdmin) {
    redirect("/")
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <ConductoresPanel />
        </main>
      </div>
    </div>
  )
}

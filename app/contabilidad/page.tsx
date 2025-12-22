import { Sidebar } from "@/components/sidebar"
import { ContabilidadDashboard } from "@/components/contabilidad/contabilidad-dashboard"

export default function ContabilidadPage() {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <ContabilidadDashboard />
        </main>
      </div>
    </div>
  )
}

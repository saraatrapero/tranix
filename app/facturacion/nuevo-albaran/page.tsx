import { Sidebar } from "@/components/sidebar"
import { NuevoAlbaranForm } from "@/components/facturacion/nuevo-albaran-form"

export default function NuevoAlbaranPage() {
  console.log('[DEBUG] NuevoAlbaranPage renderizando')
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <NuevoAlbaranForm />
        </main>
      </div>
    </div>
  )
}

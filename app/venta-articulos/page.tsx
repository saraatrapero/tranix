import { Sidebar } from "@/components/sidebar"
import { VentaArticulosHeader } from "@/components/venta-articulos/venta-articulos-header"
import { VentaBajaArticulosManager } from "@/components/venta-articulos/venta-baja-manager"

export default function VentaArticulosPage() {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <VentaArticulosHeader />
          <VentaBajaArticulosManager />
        </main>
      </div>
    </div>
  )
}

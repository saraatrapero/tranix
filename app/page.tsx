import { DashboardHeader } from "@/components/dashboard-header"
import { DashboardStats } from "@/components/dashboard-stats"
import { QuickActions } from "@/components/quick-actions"
import { RecentOrders } from "@/components/recent-orders"
import { UpcomingDeliveries } from "@/components/upcoming-deliveries"
import { Sidebar } from "@/components/sidebar"
import { PanelHoy } from "@/components/hoy/panel-hoy"

// Forzar renderizado dinámico porque los componentes usan Supabase que accede a cookies
export const dynamic = 'force-dynamic'

export default function Home() {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <DashboardHeader />
        <div className="p-6 space-y-6">
          {/* Portada «Hoy»: entregas y recogidas, cobros vencidos, presupuestos sin firmar, camiones y eventos */}
          <PanelHoy />
          <DashboardStats />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <QuickActions />
            <UpcomingDeliveries />
          </div>
          <RecentOrders />
        </div>
      </main>
    </div>
  )
}

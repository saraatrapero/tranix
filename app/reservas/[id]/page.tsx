import { Sidebar } from "@/components/sidebar"
import { ReservaDetalles } from "@/components/reservas/reserva-detalles"

interface ReservaDetallesPageProps {
  params: {
    id: string
  }
}

export default function ReservaDetallesPage({ params }: ReservaDetallesPageProps) {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <ReservaDetalles reservaId={params.id} />
        </main>
      </div>
    </div>
  )
}

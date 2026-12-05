import { Sidebar } from "@/components/sidebar"
import { ReservaDetalles } from "@/components/reservas/reserva-detalles"

interface ReservaDetallesPageProps {
  params: Promise<{ id: string }>
}

export default async function ReservaDetallesPage({ params }: ReservaDetallesPageProps) {
  const { id } = await params
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <ReservaDetalles reservaId={id} />
        </main>
      </div>
    </div>
  )
}

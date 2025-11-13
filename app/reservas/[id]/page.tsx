import { Sidebar } from "@/components/sidebar"
import { ReservaDetalles } from "@/components/reservas/reserva-detalles"

interface ReservaDetallesPageProps {
  params: {
    id: string
  }
}

export default function ReservaDetallesPage({ params }: ReservaDetallesPageProps) {
  // Evitar renderizar en hot-reload cuando Next inyecta el placeholder "[id]"
  if (!params?.id || params.id === '[id]' || params.id.includes('[')) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Cargando reserva...</p>
        </div>
      </div>
    )
  }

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

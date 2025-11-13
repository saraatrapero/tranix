import { Sidebar } from "@/components/sidebar"
import { PedidoDetalles } from "@/components/pedidos/pedido-detalles"

interface PedidoDetallesPageProps {
  params: {
    id: string
  }
}

export default function PedidoDetallesPage({ params }: PedidoDetallesPageProps) {
  // Evitar renderizar en hot-reload cuando Next inyecta el placeholder "[id]"
  if (!params?.id || params.id === '[id]' || params.id.includes('[')) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Cargando pedido...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1">
          <PedidoDetalles pedidoId={params.id} />
        </main>
      </div>
    </div>
  )
}

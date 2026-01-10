import { Sidebar } from "@/components/sidebar"
import { PedidoDetalles } from "@/components/pedidos/pedido-detalles"

interface PedidoDetallesPageProps {
  params: {
    id: string
  }
}

export default function PedidoDetallesPage({ params }: PedidoDetallesPageProps) {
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

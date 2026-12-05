import { Sidebar } from "@/components/sidebar"
import { PedidoDetalles } from "@/components/pedidos/pedido-detalles"

interface PedidoDetallesPageProps {
  params: Promise<{ id: string }>
}

export default async function PedidoDetallesPage({ params }: PedidoDetallesPageProps) {
  const { id } = await params
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1">
          <PedidoDetalles pedidoId={id} />
        </main>
      </div>
    </div>
  )
}

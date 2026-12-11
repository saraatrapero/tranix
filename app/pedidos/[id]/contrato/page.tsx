import { PaginaModulo } from "@/components/pagina-modulo"
import { ContratoPedido } from "@/components/contratos/contrato-pedido"

export const dynamic = "force-dynamic"

export default async function ContratoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <PaginaModulo titulo="Contrato de alquiler" descripcion="Revisa el contrato, fírmalo en pantalla e imprímelo">
      <ContratoPedido pedidoId={id} />
    </PaginaModulo>
  )
}

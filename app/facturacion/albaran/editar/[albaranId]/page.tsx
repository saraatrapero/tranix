import { EditarAlbaranForm } from "@/components/facturacion/editar-albaran-form"
import { Sidebar } from "@/components/sidebar"

export const dynamic = "force-dynamic"

export default async function EditarAlbaranPage({ params }: { params: Promise<{ albaranId: string }> }) {
  const { albaranId } = await params

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <EditarAlbaranForm albaranId={albaranId} />
        </main>
      </div>
    </div>
  )
}

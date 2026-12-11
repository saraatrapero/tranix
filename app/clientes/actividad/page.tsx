import { Sidebar } from "@/components/sidebar"
import { ActividadPorCliente } from "@/components/clientes/actividad-por-cliente"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export default function ActividadClientesPage() {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Link href="/clientes">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Clientes
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold">Actividad por cliente</h1>
              <p className="text-muted-foreground">Cada cliente con sus reservas, pedidos, albaranes y facturas, ordenado por el último movimiento</p>
            </div>
          </div>
          <ActividadPorCliente />
        </main>
      </div>
    </div>
  )
}

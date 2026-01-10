import { Sidebar } from "@/components/sidebar"
import { NuevaFacturaForm } from "@/components/facturacion/nueva-factura-form"
import { Suspense } from "react"

export default function NuevaFacturaPage() {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <Suspense fallback={
            <div className="flex items-center justify-center min-h-[400px]">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          }>
            <NuevaFacturaForm />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

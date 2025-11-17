import { Sidebar } from "@/components/sidebar"
// import { NuevoAlbaranForm } from "@/components/facturacion/nuevo-albaran-form"

// Componente temporal simplificado para debugging
function NuevoAlbaranFormSimple() {
  console.log('[DEBUG] NuevoAlbaranFormSimple renderizando')
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-4">Nuevo Albarán</h1>
          <p className="text-muted-foreground">Página de prueba - Componente simplificado</p>
          <p className="text-sm text-green-600 mt-4">Si ves este mensaje, el componente está funcionando correctamente.</p>
        </div>
      </div>
    </div>
  )
}

export default function NuevoAlbaranPage() {
  console.log('[DEBUG] NuevoAlbaranPage renderizando')
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6">
          <NuevoAlbaranFormSimple />
        </main>
      </div>
    </div>
  )
}

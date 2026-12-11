import type { ReactNode } from "react"
import { Sidebar } from "@/components/sidebar"

export function PaginaModulo({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 p-6 space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{titulo}</h1>
            {descripcion && <p className="text-muted-foreground">{descripcion}</p>}
          </div>
          {children}
        </main>
      </div>
    </div>
  )
}

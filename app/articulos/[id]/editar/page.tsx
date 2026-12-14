"use client"

import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { useEffect, useState } from "react"
import { getArticuloById } from "@/app/actions/articulos-actions"
import { NuevoArticuloForm } from "@/components/articulos/nuevo-articulo-form"

export default function EditarArticuloPage() {
  const params = useParams()
  const router = useRouter()
  const volver = useVolver("/articulos")
  const [articulo, setArticulo] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const cargarArticulo = async () => {
      setLoading(true)
      const id = params.id as string
      const result = await getArticuloById(id)
      if (result.success && result.data) {
        setArticulo(result.data)
      } else {
        volver()
      }
      setLoading(false)
    }
    cargarArticulo()
  }, [params.id, router])

  if (loading) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando artículo...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!articulo) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Artículo no encontrado</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-visible">
        <main className="flex-1 p-6 space-y-6 overflow-visible">
          <div className="flex items-center gap-4">
            <Link href="/articulos">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Volver
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold">Editar Artículo</h1>
              <p className="text-muted-foreground">{articulo.nombre}</p>
            </div>
          </div>
          <NuevoArticuloForm articulo={articulo} isEditing={true} />
        </main>
      </div>
    </div>
  )
}

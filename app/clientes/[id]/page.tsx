"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import { useEffect, useState, use } from "react"
import { getClienteById, deleteCliente } from "@/app/actions/clientes-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, Mail, Phone, Building2, MapPin, User, Edit, Trash2 } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Sidebar } from "@/components/sidebar"
import { FacturasDeCliente } from "@/components/facturacion/facturas-de-cliente"
import { confirmar } from "@/lib/confirmar"

export default function ClienteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [cliente, setCliente] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const cargarCliente = async () => {
      setLoading(true)
      logger.log("[ClienteDetail] Cargando cliente:", id)
      const result = await getClienteById(id)
      logger.log("[ClienteDetail] Resultado:", result)
      if (result.success && result.data) {
        setCliente(result.data)
      } else {
        console.error("[ClienteDetail] Error o sin datos:", result.error)
      }
      setLoading(false)
    }
    cargarCliente()
  }, [id])

  const handleEliminar = async () => {
    if (!await confirmar(`¿Está seguro de eliminar al cliente ${cliente?.nombre}? Esta acción no se puede deshacer.`)) {
      return
    }

    const result = await deleteCliente(id)
    if (result.success) {
      avisar("✅ Cliente eliminado exitosamente")
      router.push("/clientes")
    } else {
      avisar(`❌ Error al eliminar cliente: ${result.error}`)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando cliente...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!cliente) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <Card>
            <CardHeader>
              <CardTitle>Cliente no encontrado</CardTitle>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/clientes">Volver al listado</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1">
        <div className="container mx-auto py-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" asChild>
                <Link href="/clientes">
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <div>
                <h1 className="text-3xl font-bold">{cliente.nombre}</h1>
                <p className="text-muted-foreground">Detalles del cliente</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" asChild>
                <Link href={`/clientes/${id}/editar`}>
                  <Edit className="h-4 w-4 mr-2" />
                  Editar
                </Link>
              </Button>
              <Button variant="destructive" onClick={handleEliminar}>
                <Trash2 className="h-4 w-4 mr-2" />
                Eliminar
              </Button>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Información Personal</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start gap-3">
                  <User className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="font-medium">{cliente.nombre}</p>
                    {cliente.nif && <p className="text-sm text-muted-foreground">NIF: {cliente.nif}</p>}
                  </div>
                </div>

                {cliente.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="h-5 w-5 text-muted-foreground" />
                    <a href={`mailto:${cliente.email}`} className="text-sm hover:underline">
                      {cliente.email}
                    </a>
                  </div>
                )}

                {cliente.telefono && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-5 w-5 text-muted-foreground" />
                    <a href={`tel:${cliente.telefono}`} className="text-sm hover:underline">
                      {cliente.telefono}
                    </a>
                  </div>
                )}

                {cliente.empresa && (
                  <div className="flex items-center gap-3">
                    <Building2 className="h-5 w-5 text-muted-foreground" />
                    <p className="text-sm">{cliente.empresa}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Dirección</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {(cliente.calle || cliente.ciudad || cliente.codigo_postal) ? (
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div className="text-sm">
                      {cliente.calle && <p>{cliente.calle}</p>}
                      {(cliente.codigo_postal || cliente.ciudad) && (
                        <p className="text-muted-foreground">
                          {cliente.codigo_postal} {cliente.ciudad}
                        </p>
                      )}
                      {cliente.provincia && (
                        <p className="text-muted-foreground">{cliente.provincia}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No se ha especificado dirección</p>
                )}
              </CardContent>
            </Card>
          </div>

          {cliente.notas && (
            <Card>
              <CardHeader>
                <CardTitle>Notas</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm whitespace-pre-wrap">{cliente.notas}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Facturas</CardTitle>
              <CardDescription>Facturas emitidas a este cliente</CardDescription>
            </CardHeader>
            <CardContent>
              <FacturasDeCliente clienteId={String(cliente.id)} />
            </CardContent>
          </Card>

          {cliente.created_at && (
            <Card>
              <CardHeader>
                <CardTitle>Información del Sistema</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Fecha de registro:</span>
                  <span>{new Date(cliente.created_at).toLocaleDateString('es-ES')}</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

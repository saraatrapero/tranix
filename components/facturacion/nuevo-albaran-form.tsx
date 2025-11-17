"use client"

import type React from "react"
import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Save } from "lucide-react"
import Link from "next/link"
import { getClientesConPedidosConfirmados } from "@/app/actions/clientes-actions"
import { getUsuariosPorRol } from "@/app/actions/admin-usuarios-actions"

export function NuevoAlbaranForm({ albaranId, isEditing }: { albaranId?: string; isEditing?: boolean } = {}) {
  const router = useRouter()

  const [formData, setFormData] = useState(() => ({
    numeroAlbaran: `ALB-2025-${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
    clienteId: "",
    fechaEmision: new Date().toISOString().split("T")[0],
  }))
  const [clientes, setClientes] = useState<any[]>([])
  const [conductores, setConductores] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [dataLoaded, setDataLoaded] = useState(false)

  useEffect(() => {
    if (dataLoaded) return // Evitar múltiples ejecuciones

    const loadData = async () => {
      try {
        console.log('[NuevoAlbaran] Iniciando carga de datos...')

        // Cargar datos iniciales en paralelo pero con un solo cliente por tipo
        const [resultClientes, resultConductores] = await Promise.all([
          getClientesConPedidosConfirmados(),
          getUsuariosPorRol("conductor")
        ])

        console.log('[NuevoAlbaran] Resultados obtenidos:', {
          clientes: resultClientes.success ? resultClientes.data?.length : 'error',
          conductores: resultConductores.success ? resultConductores.data?.length : 'error'
        })

        if (resultClientes.success && resultClientes.data) {
          setClientes(resultClientes.data)
          console.log("Clientes con pedidos confirmados:", resultClientes.data.length)
        } else {
          console.error('[NuevoAlbaran] Error cargando clientes:', resultClientes.error)
        }

        if (resultConductores.success && resultConductores.data) {
          setConductores(resultConductores.data)
          console.log("Conductores cargados:", resultConductores.data.length)
        } else {
          console.error('[NuevoAlbaran] Error cargando conductores:', resultConductores.error)
        }

        console.log('[NuevoAlbaran] Carga inicial completada')
      } catch (error) {
        console.error("[NuevoAlbaran] Error en carga inicial:", error)
      } finally {
        // Asegurar que loading se desactive incluso si hay errores
        setLoading(false)
        setDataLoaded(true)
        console.log('[NuevoAlbaran] Loading desactivado')
      }
    }

    loadData()
  }, [dataLoaded])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    console.log('Formulario enviado:', formData || 'formData no disponible')
    alert('Formulario enviado (versión simplificada)')
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando datos del formulario...</p>
          </div>
        </div>
      </div>
    )
  }

  console.log('[NuevoAlbaran] Renderizando formulario simplificado, clientes:', clientes.length, 'conductores:', conductores.length)

  // Asegurar que formData esté disponible antes de renderizar
  if (!formData) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Inicializando formulario...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/facturacion">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Volver
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold">Nuevo Albarán (Simplificado)</h1>
            <p className="text-muted-foreground mt-1">
              Versión de prueba con funcionalidad básica
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información Básica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="numeroAlbaran">Número de Albarán</Label>
                <Input
                  id="numeroAlbaran"
                  value={formData?.numeroAlbaran || ""}
                  onChange={(e) => setFormData(prev => ({ ...prev, numeroAlbaran: e.target.value }))}
                  required
                />
              </div>
              <div>
                <Label htmlFor="fechaEmision">Fecha de Emisión</Label>
                <Input
                  id="fechaEmision"
                  type="date"
                  value={formData?.fechaEmision || ""}
                  onChange={(e) => setFormData(prev => ({ ...prev, fechaEmision: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div>
              <Label>Clientes disponibles: {clientes.length}</Label>
              <p className="text-sm text-muted-foreground">Conductores disponibles: {conductores.length}</p>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => router.push("/facturacion")}>
            Cancelar
          </Button>
          <Button type="submit">
            <Save className="w-4 h-4 mr-2" />
            Probar Formulario
          </Button>
        </div>
      </form>
    </div>
  )
}

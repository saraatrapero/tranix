import { Sidebar } from "@/components/sidebar"
import { DashboardHeader } from "@/components/dashboard-header"
import { ConfiguracionTabs } from "@/components/configuracion/configuracion-tabs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DepartamentoCombobox } from "@/components/configuracion/departamento-combobox"
import { getDepartamentos, updateDepartamento, deleteDepartamento } from "@/app/actions/configuracion-actions"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function ConfiguracionPage() {
  const [departamentos, setDepartamentos] = useState<Array<any>>([])
  const [editId, setEditId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState("")
  const [editActivo, setEditActivo] = useState(true)

  useEffect(() => {
    getDepartamentos().then((res) => {
      if (res.success) setDepartamentos(res.data)
    })
  }, [])

  const handleEdit = (d: any) => {
    setEditId(d.id)
    setEditNombre(d.nombre)
    setEditActivo(d.activo)
  }

  const handleSave = async () => {
    if (!editId) return
    const res = await updateDepartamento(editId, editNombre, editActivo)
    if (res.success) {
      setDepartamentos((prev) => prev.map((d) => (d.id === editId ? res.data : d)))
      setEditId(null)
      setEditNombre("")
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("¿Eliminar departamento?")) return
    const res = await deleteDepartamento(id)
    if (res.success) {
      setDepartamentos((prev) => prev.filter((d) => d.id !== id))
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <DashboardHeader />
        <main className="flex-1 p-6 space-y-6">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Configuración</h1>
            <p className="text-muted-foreground mt-1">Configura los horarios de operación y otros ajustes</p>
          </div>
          {/* Gestión avanzada de departamentos */}
          <Card>
            <CardHeader>
              <CardTitle>Gestión de Departamentos</CardTitle>
            </CardHeader>
            <CardContent>
              <DepartamentoCombobox value={undefined} onChange={() => {}} />
              <div className="mt-8 space-y-4">
                {departamentos.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 border-b pb-2">
                    {editId === d.id ? (
                      <>
                        <Input value={editNombre} onChange={(e) => setEditNombre(e.target.value)} className="w-48" />
                        <label className="flex items-center gap-1 text-sm">
                          <input type="checkbox" checked={editActivo} onChange={(e) => setEditActivo(e.target.checked)} /> Activo
                        </label>
                        <Button size="sm" onClick={handleSave}>Guardar</Button>
                        <Button size="sm" variant="outline" onClick={() => setEditId(null)}>Cancelar</Button>
                      </>
                    ) : (
                      <>
                        <span className="w-48">{d.nombre}</span>
                        <span className="text-xs px-2 py-1 rounded bg-muted/30">{d.activo ? "Activo" : "Inactivo"}</span>
                        <Button size="sm" variant="outline" onClick={() => handleEdit(d)}>Editar</Button>
                        <Button size="sm" variant="destructive" onClick={() => handleDelete(d.id)}>Eliminar</Button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  )
}

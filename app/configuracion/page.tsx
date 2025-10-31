"use client"

import { Sidebar } from "@/components/sidebar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DepartamentoCombobox } from "@/components/configuracion/departamento-combobox"
import { ConfiguracionGeneral } from "@/components/configuracion/configuracion-general"
import { getDepartamentos, updateDepartamento, deleteDepartamento } from "@/app/actions/configuracion-actions"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Plus, Edit2, Trash2, Check, X } from "lucide-react"
import { toast } from "sonner"

interface ConfigItem {
  id: string
  nombre: string
  valor: string
  activo: boolean
}

// Simulación de datos para campos configurables
const initialCategorias = [
  { id: "1", nombre: "Mobiliario", valor: "mobiliario", activo: true },
  { id: "2", nombre: "Iluminación", valor: "iluminacion", activo: true },
  { id: "3", nombre: "Sonido", valor: "sonido", activo: true },
  { id: "4", nombre: "Decoración", valor: "decoracion", activo: true },
  { id: "5", nombre: "Catering", valor: "catering", activo: true },
  { id: "6", nombre: "Tecnología", valor: "tecnologia", activo: true },
]

const initialTransportes = [
  { id: "1", nombre: "Furgoneta", valor: "furgoneta", activo: true },
  { id: "2", nombre: "Camión", valor: "camion", activo: true },
  { id: "3", nombre: "Tráiler", valor: "trailer", activo: true },
]

const initialEstadosPedido = [
  { id: "1", nombre: "Pendiente", valor: "pendiente", activo: true },
  { id: "2", nombre: "Pendiente de Pago", valor: "pendiente_pago_anticipado", activo: true },
  { id: "3", nombre: "Confirmado", valor: "confirmado", activo: true },
  { id: "4", nombre: "En Servicio", valor: "en_servicio", activo: true },
  { id: "5", nombre: "Completado", valor: "completado", activo: true },
  { id: "6", nombre: "Cancelado", valor: "cancelado", activo: true },
]

const initialTiposAlbaran = [
  { id: "1", nombre: "Entrega", valor: "entrega", activo: true },
  { id: "2", nombre: "Recogida", valor: "recogida", activo: true },
]

function ConfigSection({ 
  title, 
  items, 
  onAdd, 
  onEdit, 
  onDelete, 
  onToggle 
}: { 
  title: string
  items: ConfigItem[]
  onAdd: (nombre: string, valor: string) => void
  onEdit: (id: string, nombre: string, valor: string) => void
  onDelete: (id: string) => void
  onToggle: (id: string, activo: boolean) => void
}) {
  const [editId, setEditId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState("")
  const [editValor, setEditValor] = useState("")
  const [newNombre, setNewNombre] = useState("")
  const [newValor, setNewValor] = useState("")
  const [showAdd, setShowAdd] = useState(false)

  const handleEdit = (item: ConfigItem) => {
    setEditId(item.id)
    setEditNombre(item.nombre)
    setEditValor(item.valor)
  }

  const handleSave = () => {
    if (!editId) return
    onEdit(editId, editNombre, editValor)
    setEditId(null)
    setEditNombre("")
    setEditValor("")
    toast.success("Actualizado correctamente")
  }

  const handleAdd = () => {
    if (!newNombre.trim() || !newValor.trim()) {
      toast.error("Completa todos los campos")
      return
    }
    onAdd(newNombre, newValor)
    setNewNombre("")
    setNewValor("")
    setShowAdd(false)
    toast.success("Agregado correctamente")
  }

  const handleDelete = (id: string) => {
    if (!confirm("¿Estás seguro de eliminar este elemento?")) return
    onDelete(id)
    toast.success("Eliminado correctamente")
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">{title}</h3>
        <Button size="sm" onClick={() => setShowAdd(!showAdd)}>
          <Plus className="w-4 h-4 mr-2" />
          Agregar
        </Button>
      </div>

      {showAdd && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="text-sm font-medium">Nombre</label>
                <Input 
                  value={newNombre} 
                  onChange={(e) => setNewNombre(e.target.value)}
                  placeholder="Ej: Mobiliario"
                />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium">Valor (código)</label>
                <Input 
                  value={newValor} 
                  onChange={(e) => setNewValor(e.target.value.toLowerCase().replace(/\s+/g, '_'))}
                  placeholder="Ej: mobiliario"
                />
              </div>
              <Button size="sm" onClick={handleAdd}>
                <Check className="w-4 h-4 mr-2" />
                Guardar
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowAdd(false)}>
                <X className="w-4 h-4 mr-2" />
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="pt-6">
              {editId === item.id ? (
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <label className="text-sm font-medium">Nombre</label>
                    <Input 
                      value={editNombre} 
                      onChange={(e) => setEditNombre(e.target.value)}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-sm font-medium">Valor (código)</label>
                    <Input 
                      value={editValor} 
                      onChange={(e) => setEditValor(e.target.value.toLowerCase().replace(/\s+/g, '_'))}
                    />
                  </div>
                  <Button size="sm" onClick={handleSave}>
                    <Check className="w-4 h-4 mr-2" />
                    Guardar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditId(null)}>
                    <X className="w-4 h-4 mr-2" />
                    Cancelar
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <span className="font-medium">{item.nombre}</span>
                    <span className="text-sm text-muted-foreground ml-2">({item.valor})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={item.activo} 
                        onChange={(e) => onToggle(item.id, e.target.checked)}
                        className="rounded"
                      />
                      Activo
                    </label>
                    <Button size="sm" variant="outline" onClick={() => handleEdit(item)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => handleDelete(item.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export default function ConfiguracionPage() {
  const [departamentos, setDepartamentos] = useState<Array<any>>([])
  const [categorias, setCategorias] = useState<ConfigItem[]>(initialCategorias)
  const [transportes, setTransportes] = useState<ConfigItem[]>(initialTransportes)
  const [estadosPedido, setEstadosPedido] = useState<ConfigItem[]>(initialEstadosPedido)
  const [tiposAlbaran, setTiposAlbaran] = useState<ConfigItem[]>(initialTiposAlbaran)
  
  const [editDeptId, setEditDeptId] = useState<string | null>(null)
  const [editDeptNombre, setEditDeptNombre] = useState("")
  const [editDeptActivo, setEditDeptActivo] = useState(true)

  useEffect(() => {
    getDepartamentos().then((res) => {
      if (res.success) setDepartamentos(res.data)
    })
  }, [])

  const handleEditDept = (d: any) => {
    setEditDeptId(d.id)
    setEditDeptNombre(d.nombre)
    setEditDeptActivo(d.activo)
  }

  const handleSaveDept = async () => {
    if (!editDeptId) return
    const res = await updateDepartamento(editDeptId, editDeptNombre, editDeptActivo)
    if (res.success) {
      setDepartamentos((prev) => prev.map((d) => (d.id === editDeptId ? res.data : d)))
      setEditDeptId(null)
      setEditDeptNombre("")
      toast.success("Departamento actualizado")
    }
  }

  const handleDeleteDept = async (id: string) => {
    if (!confirm("¿Eliminar departamento?")) return
    const res = await deleteDepartamento(id)
    if (res.success) {
      setDepartamentos((prev) => prev.filter((d) => d.id !== id))
      toast.success("Departamento eliminado")
    }
  }

  // Handlers para Categorías
  const handleAddCategoria = (nombre: string, valor: string) => {
    setCategorias([...categorias, { id: Date.now().toString(), nombre, valor, activo: true }])
  }
  const handleEditCategoria = (id: string, nombre: string, valor: string) => {
    setCategorias(categorias.map(c => c.id === id ? { ...c, nombre, valor } : c))
  }
  const handleDeleteCategoria = (id: string) => {
    setCategorias(categorias.filter(c => c.id !== id))
  }
  const handleToggleCategoria = (id: string, activo: boolean) => {
    setCategorias(categorias.map(c => c.id === id ? { ...c, activo } : c))
  }

  // Handlers para Transportes
  const handleAddTransporte = (nombre: string, valor: string) => {
    setTransportes([...transportes, { id: Date.now().toString(), nombre, valor, activo: true }])
  }
  const handleEditTransporte = (id: string, nombre: string, valor: string) => {
    setTransportes(transportes.map(t => t.id === id ? { ...t, nombre, valor } : t))
  }
  const handleDeleteTransporte = (id: string) => {
    setTransportes(transportes.filter(t => t.id !== id))
  }
  const handleToggleTransporte = (id: string, activo: boolean) => {
    setTransportes(transportes.map(t => t.id === id ? { ...t, activo } : t))
  }

  // Handlers para Estados de Pedido
  const handleAddEstadoPedido = (nombre: string, valor: string) => {
    setEstadosPedido([...estadosPedido, { id: Date.now().toString(), nombre, valor, activo: true }])
  }
  const handleEditEstadoPedido = (id: string, nombre: string, valor: string) => {
    setEstadosPedido(estadosPedido.map(e => e.id === id ? { ...e, nombre, valor } : e))
  }
  const handleDeleteEstadoPedido = (id: string) => {
    setEstadosPedido(estadosPedido.filter(e => e.id !== id))
  }
  const handleToggleEstadoPedido = (id: string, activo: boolean) => {
    setEstadosPedido(estadosPedido.map(e => e.id === id ? { ...e, activo } : e))
  }

  // Handlers para Tipos de Albarán
  const handleAddTipoAlbaran = (nombre: string, valor: string) => {
    setTiposAlbaran([...tiposAlbaran, { id: Date.now().toString(), nombre, valor, activo: true }])
  }
  const handleEditTipoAlbaran = (id: string, nombre: string, valor: string) => {
    setTiposAlbaran(tiposAlbaran.map(t => t.id === id ? { ...t, nombre, valor } : t))
  }
  const handleDeleteTipoAlbaran = (id: string) => {
    setTiposAlbaran(tiposAlbaran.filter(t => t.id !== id))
  }
  const handleToggleTipoAlbaran = (id: string, activo: boolean) => {
    setTiposAlbaran(tiposAlbaran.map(t => t.id === id ? { ...t, activo } : t))
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <main className="flex-1 p-6 space-y-6">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Configuración</h1>
            <p className="text-muted-foreground mt-1">Gestiona los campos desplegables y opciones del sistema</p>
          </div>

          <Tabs defaultValue="general" className="w-full">
            <TabsList className="grid w-full grid-cols-6">
              <TabsTrigger value="general">General</TabsTrigger>
              <TabsTrigger value="categorias">Categorías</TabsTrigger>
              <TabsTrigger value="transportes">Transportes</TabsTrigger>
              <TabsTrigger value="estados">Estados Pedido</TabsTrigger>
              <TabsTrigger value="albaranes">Tipos Albarán</TabsTrigger>
              <TabsTrigger value="departamentos">Departamentos</TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="mt-6">
              <ConfiguracionGeneral />
            </TabsContent>

            <TabsContent value="categorias" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Categorías de Artículos</CardTitle>
                </CardHeader>
                <CardContent>
                  <ConfigSection
                    title="Gestión de Categorías"
                    items={categorias}
                    onAdd={handleAddCategoria}
                    onEdit={handleEditCategoria}
                    onDelete={handleDeleteCategoria}
                    onToggle={handleToggleCategoria}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="transportes" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Tipos de Transporte</CardTitle>
                </CardHeader>
                <CardContent>
                  <ConfigSection
                    title="Gestión de Transportes"
                    items={transportes}
                    onAdd={handleAddTransporte}
                    onEdit={handleEditTransporte}
                    onDelete={handleDeleteTransporte}
                    onToggle={handleToggleTransporte}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="estados" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Estados de Pedidos</CardTitle>
                </CardHeader>
                <CardContent>
                  <ConfigSection
                    title="Gestión de Estados"
                    items={estadosPedido}
                    onAdd={handleAddEstadoPedido}
                    onEdit={handleEditEstadoPedido}
                    onDelete={handleDeleteEstadoPedido}
                    onToggle={handleToggleEstadoPedido}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="albaranes" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Tipos de Albarán</CardTitle>
                </CardHeader>
                <CardContent>
                  <ConfigSection
                    title="Gestión de Tipos de Albarán"
                    items={tiposAlbaran}
                    onAdd={handleAddTipoAlbaran}
                    onEdit={handleEditTipoAlbaran}
                    onDelete={handleDeleteTipoAlbaran}
                    onToggle={handleToggleTipoAlbaran}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="departamentos" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Gestión de Departamentos</CardTitle>
                </CardHeader>
                <CardContent>
                  <DepartamentoCombobox value={undefined} onChange={() => {}} />
                  <div className="mt-8 space-y-4">
                    {departamentos.map((d) => (
                      <div key={d.id} className="flex items-center gap-2 border-b pb-2">
                        {editDeptId === d.id ? (
                          <>
                            <Input value={editDeptNombre} onChange={(e) => setEditDeptNombre(e.target.value)} className="w-48" />
                            <label className="flex items-center gap-1 text-sm">
                              <input type="checkbox" checked={editDeptActivo} onChange={(e) => setEditDeptActivo(e.target.checked)} /> Activo
                            </label>
                            <Button size="sm" onClick={handleSaveDept}>Guardar</Button>
                            <Button size="sm" variant="outline" onClick={() => setEditDeptId(null)}>Cancelar</Button>
                          </>
                        ) : (
                          <>
                            <span className="w-48">{d.nombre}</span>
                            <span className="text-xs px-2 py-1 rounded bg-muted/30">{d.activo ? "Activo" : "Inactivo"}</span>
                            <Button size="sm" variant="outline" onClick={() => handleEditDept(d)}>Editar</Button>
                            <Button size="sm" variant="destructive" onClick={() => handleDeleteDept(d.id)}>Eliminar</Button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  )
}

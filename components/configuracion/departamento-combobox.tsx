"use client"
import { useEffect, useState } from "react"
import { getDepartamentos, createDepartamento } from "@/app/actions/configuracion-actions"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export function DepartamentoCombobox({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  const [departamentos, setDepartamentos] = useState<Array<{ id: string; nombre: string }>>([])
  const [nuevoNombre, setNuevoNombre] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    getDepartamentos().then((res) => {
      if (res.success) setDepartamentos(res.data)
    })
  }, [])

  const handleAdd = async () => {
    if (!nuevoNombre.trim()) return
    setLoading(true)
    const res = await createDepartamento(nuevoNombre.trim())
    if (res.success) {
      setDepartamentos((prev) => [...prev, res.data])
      setNuevoNombre("")
      onChange(res.data.id)
    }
    setLoading(false)
  }

  return (
    <div className="space-y-2">
      <select
        className="w-full border rounded px-2 py-1"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Selecciona departamento…</option>
        {departamentos.map((d) => (
          <option key={d.id} value={d.id}>{d.nombre}</option>
        ))}
      </select>
      <div className="flex gap-2">
        <Input
          value={nuevoNombre}
          onChange={(e) => setNuevoNombre(e.target.value)}
          placeholder="Nuevo departamento"
          className="flex-1"
        />
        <Button type="button" onClick={handleAdd} disabled={loading || !nuevoNombre.trim()}>
          Añadir
        </Button>
      </div>
    </div>
  )
}

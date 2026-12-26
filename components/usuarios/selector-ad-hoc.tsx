"use client"

import { useEffect, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { getModulosAdHoc, type PermisoAdHoc } from "@/app/actions/usuarios-sistema-actions"

interface Modulo {
  id: string
  nombre: string
  nombre_display: string
}

const ACCIONES: { campo: keyof Omit<PermisoAdHoc, "modulo_id">; texto: string }[] = [
  { campo: "puede_ver", texto: "Ver" },
  { campo: "puede_crear", texto: "Crear" },
  { campo: "puede_editar", texto: "Editar" },
  { campo: "puede_eliminar", texto: "Eliminar" },
]

/**
 * Rol «Ad hoc»: elige a mano qué módulos ve el usuario y qué puede hacer en cada uno.
 * `valor` es la lista de permisos (solo cuentan los módulos con «Ver» marcado).
 */
export function SelectorAdHoc({ valor, onChange }: { valor: PermisoAdHoc[]; onChange: (v: PermisoAdHoc[]) => void }) {
  const [modulos, setModulos] = useState<Modulo[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    getModulosAdHoc().then((r) => {
      setModulos((r.data as Modulo[]) || [])
      setError(r.success ? "" : r.error || "No se pudieron cargar los módulos")
    })
  }, [])

  const permiso = (moduloId: string): PermisoAdHoc =>
    valor.find((p) => p.modulo_id === moduloId) || { modulo_id: moduloId, puede_ver: false, puede_crear: false, puede_editar: false, puede_eliminar: false }

  const cambiar = (moduloId: string, campo: keyof Omit<PermisoAdHoc, "modulo_id">, marcado: boolean) => {
    const p = { ...permiso(moduloId), [campo]: marcado }
    // Sin «Ver» no tiene sentido lo demás; y crear, editar o eliminar implican ver
    if (campo === "puede_ver" && !marcado) Object.assign(p, { puede_crear: false, puede_editar: false, puede_eliminar: false })
    if (campo !== "puede_ver" && marcado) p.puede_ver = true
    onChange([...valor.filter((x) => x.modulo_id !== moduloId), p])
  }

  const todos = (marcado: boolean) =>
    onChange(modulos.map((m) => ({ ...permiso(m.id), puede_ver: marcado, ...(marcado ? {} : { puede_crear: false, puede_editar: false, puede_eliminar: false }) })))

  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (!modulos.length) return <p className="text-sm text-muted-foreground">Cargando módulos...</p>

  const marcados = valor.filter((p) => p.puede_ver).length

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          Marca los módulos que verá este usuario y qué puede hacer en cada uno ({marcados} de {modulos.length})
        </span>
        <span className="flex gap-3">
          <button type="button" className="underline" onClick={() => todos(true)}>
            Ver todos
          </button>
          <button type="button" className="underline" onClick={() => todos(false)}>
            Ninguno
          </button>
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Módulo</th>
              {ACCIONES.map((a) => (
                <th key={a.campo} className="px-3 py-2 text-center font-medium">
                  {a.texto}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modulos.map((m) => {
              const p = permiso(m.id)
              return (
                <tr key={m.id} className="border-t">
                  <td className="px-3 py-2">{m.nombre_display || m.nombre}</td>
                  {ACCIONES.map((a) => (
                    <td key={a.campo} className="px-3 py-2 text-center">
                      <Checkbox
                        checked={Boolean(p[a.campo])}
                        onCheckedChange={(v) => cambiar(m.id, a.campo, v === true)}
                        aria-label={`${a.texto} ${m.nombre_display || m.nombre}`}
                      />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

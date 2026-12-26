"use client"

import { useCallback, useEffect, useState } from "react"
import { ChevronDown, ChevronRight, Save } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  getUnidadesArticulo,
  cambiarEstadoUnidades,
  actualizarBloque,
  type UnidadArticulo,
} from "@/app/actions/bloques-articulos-actions"
import { getCategorias } from "@/app/actions/configuracion-actions"

const ESTADOS = [
  { valor: "disponible", etiqueta: "Disponible", clase: "bg-green-100 text-green-800" },
  { valor: "alquilado", etiqueta: "Alquilado", clase: "bg-blue-100 text-blue-800" },
  { valor: "mantenimiento", etiqueta: "Mantenimiento", clase: "bg-amber-100 text-amber-800" },
  { valor: "dañado", etiqueta: "Dañado", clase: "bg-red-100 text-red-800" },
]

interface Props {
  articuloId: string
  stockTotal: number
  precioDia: number
  categoria: string
  onCambio: () => void
}

/** Bloque desplegable de un artículo: unidades numeradas, estado por unidad y edición de precio/familia del bloque. */
export function BloqueUnidades({ articuloId, stockTotal, precioDia, categoria, onCambio }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [unidades, setUnidades] = useState<UnidadArticulo[] | null>(null)
  const [cargando, setCargando] = useState(false)
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [precio, setPrecio] = useState(String(precioDia))
  const [familia, setFamilia] = useState(categoria)
  const [familias, setFamilias] = useState<{ valor: string; nombre: string }[]>([])
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    const r = await getUnidadesArticulo(articuloId)
    setUnidades(r.data)
    setCargando(false)
  }, [articuloId])

  useEffect(() => {
    if (!abierto) return
    if (unidades === null) cargar()
    if (familias.length === 0) {
      getCategorias().then((r: any) => {
        if (r?.success) setFamilias((r.data || []).map((c: any) => ({ valor: c.valor, nombre: c.nombre })))
      })
    }
  }, [abierto, unidades, familias.length, cargar])

  const contar = (estado: string) => (unidades || []).filter((u) => u.estado === estado).length

  const alternar = (id: string) =>
    setSeleccion((prev) => {
      const n = new Set(prev)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  const aplicarEstado = async (ids: string[], estado: string) => {
    if (ids.length === 0) return
    setMensaje(null)
    const r = await cambiarEstadoUnidades(ids, estado)
    if (!r.success) {
      setMensaje(r.error || "No se pudo cambiar el estado")
      return
    }
    setSeleccion(new Set())
    await cargar()
    onCambio()
  }

  const guardarBloque = async () => {
    const p = Number(precio.replace(",", "."))
    const cambios: { precio_dia?: number; categoria?: string } = {}
    if (p !== precioDia) cambios.precio_dia = p
    if (familia !== categoria) cambios.categoria = familia
    if (Object.keys(cambios).length === 0) return
    setGuardando(true)
    setMensaje(null)
    const r = await actualizarBloque(articuloId, cambios)
    setGuardando(false)
    if (!r.success) {
      setMensaje(r.error || "No se pudo guardar")
      return
    }
    setMensaje("Bloque actualizado")
    onCambio()
  }

  return (
    <div className="border-t pt-2">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex w-full items-center gap-1 text-left text-xs font-medium text-blue-700 hover:underline"
      >
        {abierto ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        Bloque de {stockTotal} uds. · ver unidades
      </button>

      {abierto && (
        <div className="mt-3 space-y-3">
          <a className="text-xs underline" href={`/articulos/etiquetas?articulo=${articuloId}`}>
            Imprimir etiquetas QR de estas unidades
          </a>
          {/* Edición del bloque completo */}
          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-muted/40 p-2">
            <label className="text-xs">
              Precio/día (todo el bloque)
              <Input
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                inputMode="decimal"
                className="mt-1 h-8 w-28"
              />
            </label>
            <label className="text-xs">
              Familia
              <select
                value={familia}
                onChange={(e) => setFamilia(e.target.value)}
                className="mt-1 h-8 rounded-md border bg-background px-2 text-sm"
              >
                {!familias.some((f) => f.valor === familia) && <option value={familia}>{familia || "Sin familia"}</option>}
                {familias.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.nombre}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" className="h-8" onClick={guardarBloque} disabled={guardando}>
              <Save className="mr-1 h-3.5 w-3.5" />
              Aplicar al bloque
            </Button>
          </div>

          {/* Resumen por estado */}
          {unidades && unidades.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ESTADOS.map((e) => (
                <span key={e.valor} className={`rounded-full px-2 py-0.5 text-xs ${e.clase}`}>
                  {e.etiqueta}: {contar(e.valor)}
                </span>
              ))}
            </div>
          )}

          {/* Acciones sobre varias unidades */}
          {seleccion.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">{seleccion.size} seleccionadas →</span>
              {ESTADOS.map((e) => (
                <Button
                  key={e.valor}
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => aplicarEstado(Array.from(seleccion), e.valor)}
                >
                  {e.etiqueta}
                </Button>
              ))}
            </div>
          )}

          {cargando && <p className="text-xs text-muted-foreground">Cargando unidades…</p>}
          {unidades && unidades.length === 0 && !cargando && (
            <p className="text-xs text-muted-foreground">
              Este artículo no tiene unidades numeradas registradas (solo stock total: {stockTotal}).
            </p>
          )}

          {unidades && unidades.length > 0 && (
            <ul className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
              {unidades.map((u) => {
                const e = ESTADOS.find((x) => x.valor === u.estado)
                return (
                  <li key={u.id} className="flex items-center gap-2 rounded border px-2 py-1 text-xs">
                    <input
                      type="checkbox"
                      checked={seleccion.has(u.id)}
                      onChange={() => alternar(u.id)}
                      aria-label={`Seleccionar ${u.codigo_unico}`}
                    />
                    <span className="font-mono font-semibold">{u.codigo_unico}</span>
                    <select
                      value={u.estado}
                      onChange={(ev) => aplicarEstado([u.id], ev.target.value)}
                      className={`ml-auto rounded px-1.5 py-0.5 text-xs ${e?.clase || ""}`}
                    >
                      {ESTADOS.map((x) => (
                        <option key={x.valor} value={x.valor}>
                          {x.etiqueta}
                        </option>
                      ))}
                    </select>
                  </li>
                )
              })}
            </ul>
          )}
          {mensaje && <Badge variant="secondary">{mensaje}</Badge>}
        </div>
      )}
    </div>
  )
}

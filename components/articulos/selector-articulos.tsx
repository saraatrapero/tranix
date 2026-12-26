"use client"

import { useMemo, useState } from "react"
import { tarifaArticulo } from "@/lib/importes"
import { Loader2, Plus, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { FamiliaSeccion } from "@/components/articulos/familia-seccion"
import { agruparPorFamilia, claveFamilia } from "@/lib/familias"

/** Se pintan por tandas: una familia puede tener cientos de unidades. */
const TANDA = 50

export interface ArticuloSelector {
  id: string
  nombre: string
  codigo?: string
  categoria?: string
  precio_dia?: number
  precio_por_dia?: number
  precios?: unknown
}

interface Props<T extends ArticuloSelector> {
  articulos: T[]
  cargando: boolean
  error?: string
  onAgregar: (articulo: T) => Promise<void>
}

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" })

/** Elegir artículos por familia (plegadas) o buscando por nombre, código o familia. */
export function SelectorArticulos<T extends ArticuloSelector>({ articulos, cargando, error, onAgregar }: Props<T>) {
  const [busqueda, setBusqueda] = useState("")
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  const [visibles, setVisibles] = useState<Record<string, number>>({})
  const [agregando, setAgregando] = useState<string | null>(null)

  const palabras = busqueda.trim() ? claveFamilia(busqueda).split(" ") : []
  const filtro = palabras.join(" ")
  const familias = useMemo(() => {
    const lista = filtro
      ? articulos.filter((a) => {
          const texto = claveFamilia(`${a.nombre} ${a.codigo ?? ""} ${a.categoria ?? ""}`)
          return filtro.split(" ").every((p) => texto.includes(p))
        })
      : articulos
    return agruparPorFamilia(lista, (a) => a.categoria, (a) => a.nombre || "")
  }, [articulos, filtro])

  if (cargando) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }
  if (error) return <p role="alert" className="text-center text-destructive py-8">{error}</p>
  if (articulos.length === 0) {
    return <p className="text-center text-muted-foreground py-8">No hay más artículos disponibles para agregar</p>
  }

  const alternar = (clave: string) =>
    setAbiertas((prev) => {
      const n = new Set(prev)
      if (!n.delete(clave)) n.add(clave)
      return n
    })

  const agregar = async (articulo: T) => {
    setAgregando(articulo.id)
    try {
      await onAgregar(articulo)
    } finally {
      setAgregando(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Buscar artículo"
          placeholder="Buscar por nombre, código o familia"
          className="pl-9"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {familias.length === 0 && (
        <p className="text-center text-muted-foreground py-8">Ningún artículo coincide con «{busqueda.trim()}»</p>
      )}

      {familias.map((familia) => {
        const tope = visibles[familia.clave] ?? TANDA
        const quedan = familia.articulos.length - tope
        return (
          <FamiliaSeccion
            key={familia.clave}
            nombre={familia.nombre}
            total={familia.articulos.length}
            abierta={filtro !== "" || abiertas.has(familia.clave)}
            onToggle={() => alternar(familia.clave)}
          >
            {familia.articulos.slice(0, tope).map((articulo) => (
              <Card key={articulo.id} className="p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{articulo.nombre}</p>
                    <p className="text-sm text-muted-foreground">Código: {articulo.codigo || "N/A"}</p>
                    <p className="text-sm text-muted-foreground">
                      {euros.format(tarifaArticulo(articulo).precio_unitario)} {tarifaArticulo(articulo).unidad_facturacion}
                    </p>
                  </div>
                  <Button type="button" size="sm" disabled={agregando !== null} onClick={() => agregar(articulo)}>
                    {agregando === articulo.id ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4 mr-2" />
                    )}
                    Agregar
                  </Button>
                </div>
              </Card>
            ))}
            {quedan > 0 && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => setVisibles((v) => ({ ...v, [familia.clave]: tope + TANDA }))}
              >
                Ver más ({quedan})
              </Button>
            )}
          </FamiliaSeccion>
        )
      })}
    </div>
  )
}

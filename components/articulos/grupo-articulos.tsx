"use client"

import { useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { ChevronDown, ChevronRight, Edit, Eye } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { BloqueUnidades } from "@/components/articulos/bloque-unidades"

interface ArticuloGrupo {
  id: string
  nombre: string
  codigo: string
  categoria: string
  descripcion?: string
  imagenes?: string[]
  precio_dia: number
  stock_disponible: number
  stock_total: number
}

/** Varios artículos existentes con el mismo nombre, mostrados como un único bloque con sus unidades. */
export function GrupoArticulos({
  nombre,
  miembros,
  onCambio,
}: {
  nombre: string
  miembros: ArticuloGrupo[]
  onCambio: () => void
}) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const unidades = miembros.reduce((s, m) => s + (m.stock_total || 0), 0)
  const disponibles = miembros.reduce((s, m) => s + (m.stock_disponible || 0), 0)
  const imagen = miembros.find((m) => m.imagenes?.[0])?.imagenes?.[0]
  const precios = Array.from(new Set(miembros.map((m) => m.precio_dia)))

  return (
    <Card className="rounded-xl shadow-sm">
      <CardContent className="p-5 space-y-3">
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          className="flex w-full items-center gap-4 text-left"
        >
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
            {imagen && <Image src={imagen} alt={nombre} fill className="object-cover" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-gray-900">
              {nombre} <span className="font-normal text-gray-500">×{unidades}</span>
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="secondary">{miembros.length} referencias</Badge>
              <span className="text-gray-500">
                {disponibles}/{unidades} disponibles
              </span>
              <span className="font-medium text-blue-700">
                {precios.length === 1 ? `${formatCurrency(precios[0])}/día` : `${formatCurrency(Math.min(...precios))} – ${formatCurrency(Math.max(...precios))}/día`}
              </span>
            </div>
          </div>
          {abierto ? <ChevronDown className="h-5 w-5 shrink-0" /> : <ChevronRight className="h-5 w-5 shrink-0" />}
        </button>

        {abierto && (
          <ul className="space-y-2">
            {miembros.map((m) => (
              <li key={m.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{m.codigo || "—"}</span>
                  <span className="min-w-0 flex-1 truncate text-gray-700">{m.descripcion || m.nombre}</span>
                  <span className="text-gray-500">
                    {m.stock_disponible}/{m.stock_total}
                  </span>
                  <span className="font-medium text-blue-700">{formatCurrency(m.precio_dia)}</span>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => router.push(`/articulos/${m.id}`)} aria-label="Ver">
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => router.push(`/articulos/${m.id}/editar`)} aria-label="Editar">
                    <Edit className="h-4 w-4" />
                  </Button>
                </div>
                {m.stock_total > 1 && (
                  <div className="mt-2">
                    <BloqueUnidades
                      articuloId={m.id}
                      stockTotal={m.stock_total}
                      precioDia={m.precio_dia}
                      categoria={m.categoria}
                      onCambio={onCambio}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

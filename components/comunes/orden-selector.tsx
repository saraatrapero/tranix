"use client"

import { ArrowUpDown } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { OrdenAgrupacion } from "@/lib/agrupar-clientes"

const OPCIONES: { valor: OrdenAgrupacion; etiqueta: string }[] = [
  { valor: "cliente-az", etiqueta: "Cliente (A → Z)" },
  { valor: "cliente-za", etiqueta: "Cliente (Z → A)" },
  { valor: "reciente", etiqueta: "Más reciente primero" },
  { valor: "antigua", etiqueta: "Más antiguo primero" },
  { valor: "importe-desc", etiqueta: "Mayor importe" },
  { valor: "importe-asc", etiqueta: "Menor importe" },
]

/** Desplegable "Ordenar por" estilo explorador de archivos. */
export function OrdenSelector({ valor, onChange }: { valor: OrdenAgrupacion; onChange: (v: OrdenAgrupacion) => void }) {
  return (
    <div className="flex items-center gap-2">
      <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
      <Select value={valor} onValueChange={(v) => onChange(v as OrdenAgrupacion)}>
        <SelectTrigger className="w-[210px]">
          <SelectValue placeholder="Ordenar por" />
        </SelectTrigger>
        <SelectContent>
          {OPCIONES.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.etiqueta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

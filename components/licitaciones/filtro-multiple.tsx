"use client"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ChevronDown } from "lucide-react"

export interface Opcion {
  valor: string
  nombre: string
  cuantas?: number
}

/** Desplegable con casillas para elegir varias opciones. Sin ninguna marcada no filtra. */
export function FiltroMultiple({ nombre, todos, opciones, elegidas, onCambio }: { nombre: string; todos: string; opciones: Opcion[]; elegidas: string[]; onCambio: (v: string[]) => void }) {
  const texto =
    elegidas.length === 0 ? todos : elegidas.length === 1 ? opciones.find((o) => o.valor === elegidas[0])?.nombre || elegidas[0] : `${nombre}: ${elegidas.length} elegidas`
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filtrar por ${nombre.toLowerCase()}: ${texto}`}
          className={`flex h-10 max-w-full items-center gap-2 rounded-md border bg-background px-3 text-sm ${elegidas.length ? "border-orange-500 font-medium" : ""}`}
        >
          <span className="truncate">{texto}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 w-72 max-w-[calc(100vw-2rem)] overflow-auto p-2">
        <div role="group" aria-label={nombre}>
          {opciones.length === 0 && <p className="p-2 text-sm text-muted-foreground">No hay opciones con los demás filtros.</p>}
          {opciones.map((o) => (
            <label key={o.valor} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-orange-500"
                checked={elegidas.includes(o.valor)}
                onChange={(e) => onCambio(e.target.checked ? [...elegidas, o.valor] : elegidas.filter((x) => x !== o.valor))}
              />
              <span className="min-w-0 flex-1">{o.nombre}</span>
              {o.cuantas !== undefined && <span className="text-muted-foreground">{o.cuantas}</span>}
            </label>
          ))}
        </div>
        {elegidas.length > 0 && (
          <button type="button" className="mt-1 min-h-10 w-full rounded-md border-t px-2 text-left text-sm font-medium hover:bg-muted" onClick={() => onCambio([])}>
            {todos}
          </button>
        )}
      </PopoverContent>
    </Popover>
  )
}

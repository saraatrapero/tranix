"use client"

import type { ReactNode } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"

interface FamiliaSeccionProps {
  nombre: string
  total: number
  /** texto secundario, p. ej. "12 uds. disponibles" */
  detalle?: string
  abierta: boolean
  onToggle: () => void
  children: ReactNode
}

/** Cabecera plegable de una familia de artículos + su contenido. */
export function FamiliaSeccion({ nombre, total, detalle, abierta, onToggle, children }: FamiliaSeccionProps) {
  return (
    <section className="space-y-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierta}
        className="flex w-full items-center gap-2 rounded-lg border bg-muted/40 px-4 py-2.5 text-left hover:bg-muted"
      >
        {abierta ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
        <span className="font-semibold">{nombre}</span>
        <Badge variant="secondary">{total}</Badge>
        {detalle && <span className="ml-auto text-xs text-muted-foreground">{detalle}</span>}
      </button>
      {abierta && children}
    </section>
  )
}

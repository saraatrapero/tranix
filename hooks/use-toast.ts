'use client'

/**
 * Avisos de la app. Antes este hook guardaba los avisos en memoria pero ninguna pantalla los
 * pintaba (no había <Toaster> de este sistema), así que los mensajes de éxito o error de
 * Usuarios, Clientes, Proveedores o Disponibilidad no se veían. Ahora usa el mismo sistema
 * que el resto de la app (sonner, montado en el layout), con la misma forma de llamarlo.
 */
import * as React from 'react'
import { toast as sonner } from 'sonner'

type Opciones = {
  title?: React.ReactNode
  description?: React.ReactNode
  variant?: 'default' | 'destructive' | string
  duration?: number
}

function toast({ title, description, variant, duration }: Opciones) {
  const mensaje = (title ?? description ?? '') as React.ReactNode
  const extra = title && description ? { description } : {}
  const id =
    variant === 'destructive'
      ? sonner.error(mensaje as any, { ...extra, duration })
      : sonner.success(mensaje as any, { ...extra, duration })
  return { id: String(id), dismiss: () => sonner.dismiss(id), update: (o: Opciones) => toast(o) }
}

function useToast() {
  return { toasts: [] as never[], toast, dismiss: (id?: string) => sonner.dismiss(id) }
}

export { useToast, toast }

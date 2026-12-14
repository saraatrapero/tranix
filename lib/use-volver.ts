"use client"

import { useCallback } from "react"
import { useRouter } from "next/navigation"

/**
 * Vuelve a la pantalla desde la que se abrió el formulario (listado, detalle, Servicios...).
 * Si no hay historial (enlace abierto en una pestaña nueva) va a `fallback`.
 * Usar al terminar, guardar o cancelar cualquier formulario.
 */
export function useVolver(fallback: string) {
  const router = useRouter()
  return useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back()
    else router.push(fallback)
  }, [router, fallback])
}

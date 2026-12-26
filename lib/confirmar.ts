'use client'

/**
 * Sustitutos de confirm() y prompt(): abren un diálogo de la app en lugar de la
 * ventana del navegador. El diálogo lo pinta <Confirmador /> (montado en el layout).
 */

export type PeticionDialogo = {
  id: number
  tipo: 'confirmar' | 'texto'
  mensaje: string
  titulo?: string
  textoAceptar?: string
  peligroso: boolean
  valorInicial?: string
  resolver: (valor: any) => void
}

type Opciones = { titulo?: string; textoAceptar?: string; peligroso?: boolean }

let oyente: ((p: PeticionDialogo) => void) | null = null
let siguienteId = 1

export function registrarConfirmador(fn: ((p: PeticionDialogo) => void) | null) {
  oyente = fn
}

const PALABRAS_PELIGRO = /eliminar|borrar|cancelar|desactivar|sobrescrib|restaurar|histórico/i

/** Pregunta sí/no. Devuelve true si se acepta. */
export function confirmar(mensaje: string, opciones: Opciones = {}): Promise<boolean> {
  if (!oyente) return Promise.resolve(typeof window !== 'undefined' ? window.confirm(mensaje) : false)
  return new Promise((resolver) =>
    oyente!({
      id: siguienteId++,
      tipo: 'confirmar',
      mensaje,
      titulo: opciones.titulo,
      textoAceptar: opciones.textoAceptar,
      peligroso: opciones.peligroso ?? PALABRAS_PELIGRO.test(mensaje),
      resolver,
    }),
  )
}

/** Pide un texto o importe. Devuelve null si se cancela. */
export function pedirTexto(mensaje: string, valorInicial = '', opciones: Opciones = {}): Promise<string | null> {
  if (!oyente) return Promise.resolve(typeof window !== 'undefined' ? window.prompt(mensaje, valorInicial) : null)
  return new Promise((resolver) =>
    oyente!({
      id: siguienteId++,
      tipo: 'texto',
      mensaje,
      titulo: opciones.titulo,
      textoAceptar: opciones.textoAceptar,
      peligroso: opciones.peligroso ?? false,
      valorInicial,
      resolver,
    }),
  )
}

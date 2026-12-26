'use client'

import { toast } from 'sonner'

/**
 * Sustituto de alert(): muestra un aviso de la app en lugar de la ventana del navegador.
 * Elige el tipo por el texto: errores y advertencias en rojo/ámbar, confirmaciones en verde.
 */
export function avisar(mensaje: unknown): void {
  const texto = String(mensaje ?? '').trim()
  const limpio = texto.replace(/^(❌|⚠️|✅|✓|ℹ️)\s*/u, '')
  if (/^❌|^error|no se pudo|no se ha podido|fall[oó]|inv[aá]lid/i.test(texto)) toast.error(limpio, { duration: 6000 })
  else if (/^⚠️|^atenci[oó]n|por favor|debes|falta|selecciona|introduce|rellena|completa/i.test(texto)) toast.warning(limpio, { duration: 5000 })
  else if (/^✅|^✓|correctamente|guardad|cread|enviad|copiad|actualizad/i.test(texto)) toast.success(limpio)
  else toast(limpio)
}

'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { registrarConfirmador, type PeticionDialogo } from '@/lib/confirmar'

/** Pinta los diálogos que piden confirmar() y pedirTexto(). Uno a la vez, en orden. */
export function Confirmador() {
  const [cola, setCola] = useState<PeticionDialogo[]>([])
  const [valor, setValor] = useState('')
  const actual = cola[0]
  const respondida = useRef<number | null>(null)

  useEffect(() => {
    registrarConfirmador((p) => setCola((c) => [...c, p]))
    return () => registrarConfirmador(null)
  }, [])

  useEffect(() => {
    if (actual) setValor(actual.valorInicial ?? '')
  }, [actual?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const responder = (aceptado: boolean) => {
    if (!actual || respondida.current === actual.id) return
    respondida.current = actual.id
    if (actual.tipo === 'texto') actual.resolver(aceptado ? valor : null)
    else actual.resolver(aceptado)
    setCola((c) => c.slice(1))
  }

  const titulo = actual?.titulo ?? (actual?.tipo === 'texto' ? 'Introduce el dato' : actual?.peligroso ? '¿Seguro?' : 'Confirmar')

  return (
    <AlertDialog open={!!actual} onOpenChange={(abierto) => { if (!abierto) responder(false) }}>
      {actual && (
        <AlertDialogContent key={actual.id}>
          <AlertDialogHeader>
            <AlertDialogTitle>{titulo}</AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-line">{actual.mensaje}</AlertDialogDescription>
          </AlertDialogHeader>
          {actual.tipo === 'texto' && (
            <Input
              autoFocus
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); responder(true) } }}
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => responder(false)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => responder(true)}
              className={actual.peligroso ? 'bg-destructive text-white hover:bg-destructive/90' : undefined}
            >
              {actual.textoAceptar ?? (actual.tipo === 'texto' ? 'Aceptar' : actual.peligroso ? 'Sí, continuar' : 'Aceptar')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}

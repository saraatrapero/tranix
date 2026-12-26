"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Bug, Loader2 } from "lucide-react"
import { getErroresRecientes, marcarErroresRevisados, type ErrorApp } from "@/app/actions/errores-actions"

const fh = (s: string) => new Date(s).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })

/** Errores del servidor de la app: para enterarse antes que el cliente. */
export function ErroresRecientes() {
  const [errores, setErrores] = useState<ErrorApp[] | null>(null)
  const [pend24, setPend24] = useState(0)
  const [aviso, setAviso] = useState("")

  const cargar = () =>
    getErroresRecientes(true).then((r) => {
      setErrores(r.errores)
      setPend24(r.pendientes24h)
      setAviso(r.success ? "" : r.error || "")
    })
  useEffect(() => {
    cargar()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bug className="h-5 w-5" /> Errores de la aplicación
          {pend24 > 0 && <Badge variant="destructive">{pend24} en las últimas 24 h</Badge>}
        </CardTitle>
        <CardDescription>Errores del servidor sin revisar. Los datos sensibles (contraseñas, tokens, firmas) no se guardan.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {errores === null ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        ) : aviso ? (
          <p className="text-muted-foreground">{aviso}</p>
        ) : errores.length === 0 ? (
          <p className="text-muted-foreground">No hay errores pendientes. 👍</p>
        ) : (
          <>
            <ul className="max-h-80 divide-y overflow-auto">
              {errores.map((e) => (
                <li key={e.id} className="py-1.5">
                  <span className="text-xs text-muted-foreground">
                    {fh(e.creado_en)}
                    {e.origen ? ` · ${e.origen}` : ""}
                  </span>
                  <p className="break-words font-mono text-xs">{e.mensaje}</p>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="outline" onClick={async () => (await marcarErroresRevisados("todos")).success && cargar()}>
              Marcar todos como revisados
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}

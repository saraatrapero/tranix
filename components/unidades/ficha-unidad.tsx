"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { getFichaUnidad, registrarUnidadEnAlbaran, type FichaUnidad } from "@/app/actions/unidades-qr-actions"

const fh = (s: string) => new Date(s).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })

export function FichaUnidadQR({ id }: { id: string }) {
  const [ficha, setFicha] = useState<FichaUnidad | null>(null)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [guardando, setGuardando] = useState<string | null>(null)

  const cargar = () =>
    getFichaUnidad(id).then((r) => {
      if (r.success && r.ficha) setFicha(r.ficha)
      else setError(r.error || "No se pudo cargar la unidad")
    })
  useEffect(() => {
    cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const registrar = async (albaranId: string) => {
    setGuardando(albaranId)
    const r = await registrarUnidadEnAlbaran(albaranId, id)
    setGuardando(null)
    setAviso(r.success ? `${r.codigo} registrada como ${r.accion}${r.repetida ? " (ya lo estaba)" : ""}.` : r.error || "No se pudo registrar")
    if (r.success) cargar()
  }

  if (error) return <p className="text-red-600">{error}</p>
  if (!ficha)
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
      </p>
    )

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{ficha.codigo}</span>
            <Badge variant="secondary" className="capitalize">
              {ficha.estado}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm space-y-1">
          <p>{ficha.articulo}</p>
          {ficha.ubicacion && <p className="text-muted-foreground">Ubicación: {ficha.ubicacion}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registrar en un servicio de hoy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {ficha.servicios.length === 0 ? (
            <p className="text-muted-foreground">No hay entregas ni recogidas pendientes hoy con este artículo.</p>
          ) : (
            ficha.servicios.map((s) => (
              <div key={s.albaranId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
                <span>
                  <Badge variant={s.tipo === "recogida" ? "secondary" : "default"} className="mr-2 capitalize">
                    {s.tipo}
                  </Badge>
                  {s.cliente} · albarán {s.numero}
                </span>
                <Button size="sm" onClick={() => registrar(s.albaranId)} disabled={guardando === s.albaranId}>
                  {guardando === s.albaranId && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {s.tipo === "recogida" ? "Marcar recogida" : "Marcar entregada"}
                </Button>
              </div>
            ))
          )}
          {aviso && <p className="text-sm">{aviso}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Últimos movimientos</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {ficha.movimientos.length === 0 ? (
            <p className="text-muted-foreground">Sin movimientos registrados por QR.</p>
          ) : (
            <ul className="divide-y">
              {ficha.movimientos.map((m, i) => (
                <li key={i} className="flex justify-between gap-2 py-1.5">
                  <span className="capitalize">
                    {m.accion} · albarán {m.albaran}
                  </span>
                  <span className="text-muted-foreground">
                    {fh(m.fecha)}
                    {m.usuario ? ` · ${m.usuario}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Loader2, Truck, Wallet, FileSignature, Navigation, Megaphone } from "lucide-react"
import { getPanelHoy, type PanelHoy as Datos } from "@/app/actions/hoy-actions"

const eur = (n: number) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fecha = (iso: string) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit" }) : "")
const ESTADO_VEHICULO: Record<string, string> = { moviendo: "En ruta", parado: "Parado", sin_senal: "Sin señal", sin_datos: "Sin datos" }

function Bloque({ titulo, icono: Icono, enlace, children }: { titulo: string; icono: React.ElementType; enlace?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-base">
          <span className="flex items-center gap-2">
            <Icono className="h-4 w-4" />
            {titulo}
          </span>
          {enlace && (
            <Link href={enlace} className="text-xs font-normal underline text-muted-foreground">
              Ver todo
            </Link>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">{children}</CardContent>
    </Card>
  )
}

const Vacio = ({ texto }: { texto: string }) => <p className="text-muted-foreground">{texto}</p>

/** Portada «Hoy»: lo que hay que hacer hoy y mañana, lo que falta cobrar y lo pendiente de firmar. */
export function PanelHoy() {
  const [d, setD] = useState<Datos | null>(null)

  useEffect(() => {
    getPanelHoy().then(setD).catch(() => setD({ hoy: "", manana: "" }))
  }, [])

  if (!d) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando el día de hoy…
      </div>
    )
  }

  const deHoy = d.servicios?.filter((s) => s.dia === "hoy") || []
  const deManana = d.servicios?.filter((s) => s.dia === "manana") || []

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Hoy</h2>
        {d.hoy && <p className="text-muted-foreground capitalize">{new Date(d.hoy + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {d.servicios && (
          <Bloque titulo={`Entregas y recogidas (${deHoy.length} hoy · ${deManana.length} mañana)`} icono={Truck} enlace="/servicios">
            {d.servicios.length === 0 ? (
              <Vacio texto="No hay entregas ni recogidas pendientes para hoy ni mañana." />
            ) : (
              <ul className="divide-y">
                {[...deHoy, ...deManana].slice(0, 12).map((s) => (
                  <li key={s.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium">
                        <Badge variant={s.tipo === "recogida" ? "secondary" : "default"} className="mr-2 capitalize">
                          {s.tipo}
                        </Badge>
                        {s.cliente || "Sin cliente"}
                      </p>
                      <p className="text-muted-foreground truncate">
                        {s.detalle ? `${s.detalle} · ` : ""}
                        {s.direccion || "Sin dirección"}
                      </p>
                    </div>
                    <div className="text-right text-xs text-muted-foreground shrink-0">
                      <p className="font-medium text-foreground">{s.dia === "hoy" ? "Hoy" : "Mañana"}{s.horario ? ` · ${s.horario}` : ""}</p>
                      <p>{s.conductor || "Sin conductor"}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Bloque>
        )}

        {d.deuda && (
          <Bloque titulo="Cobros vencidos" icono={Wallet} enlace="/cobros">
            {d.deuda.facturasVencidas === 0 ? (
              <Vacio texto="No hay facturas vencidas. 👍" />
            ) : (
              <>
                <p className="mb-2 text-2xl font-bold text-red-600">
                  {eur(d.deuda.totalVencido)} <span className="text-sm font-normal text-muted-foreground">en {d.deuda.facturasVencidas} facturas</span>
                </p>
                <ul className="divide-y">
                  {d.deuda.clientes.map((c) => (
                    <li key={c.nombre} className="flex justify-between py-1.5">
                      <span className="truncate">{c.nombre}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {eur(c.vencido)} · {c.dias} días
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Bloque>
        )}

        {d.presupuestos && (
          <Bloque titulo="Presupuestos sin firmar" icono={FileSignature} enlace="/reservas">
            {d.presupuestos.length === 0 ? (
              <Vacio texto="No hay presupuestos pendientes de firma." />
            ) : (
              <ul className="divide-y">
                {d.presupuestos.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-1.5">
                    <Link href={`/reservas/${p.id}`} className="min-w-0 hover:underline">
                      <span className="font-medium">{p.numero}</span> · <span className="truncate">{p.cliente}</span>
                      <span className="block text-xs text-muted-foreground">Empieza el {fecha(p.fechaInicio)} · {eur(p.total)}</span>
                    </Link>
                    <Badge variant={p.diasEsperando > 7 ? "destructive" : "secondary"} className="shrink-0">
                      {p.diasEsperando} días esperando
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Bloque>
        )}

        {(d.flota || d.eventos) && (
          <div className="space-y-4">
            {d.flota && (
              <Bloque titulo={`Camiones: ${d.flota.enRuta} en ruta de ${d.flota.total}`} icono={Navigation} enlace="/flota">
                <div className="flex flex-wrap gap-2">
                  {d.flota.vehiculos.map((v) => (
                    <Badge key={v.nombre} variant={v.estado === "moviendo" ? "default" : "outline"}>
                      {v.nombre} · {ESTADO_VEHICULO[v.estado] || v.estado}
                    </Badge>
                  ))}
                </div>
              </Bloque>
            )}
            {d.eventos && (
              <Bloque titulo="Eventos próximos (30 días)" icono={Megaphone} enlace="/prospeccion">
                {d.eventos.length === 0 ? (
                  <Vacio texto="No hay eventos en los próximos 30 días." />
                ) : (
                  <ul className="divide-y">
                    {d.eventos.map((e) => (
                      <li key={e.id} className="flex justify-between gap-3 py-1.5">
                        <span className="min-w-0">
                          <span className="font-medium">{e.evento}</span>
                          <span className="block truncate text-xs text-muted-foreground">{e.lugar}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {fecha(e.fecha)} · {e.dias === 0 ? "hoy" : `en ${e.dias} días`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Bloque>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

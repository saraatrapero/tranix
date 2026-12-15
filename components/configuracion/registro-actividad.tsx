"use client"

import { Fragment, useCallback, useEffect, useState } from "react"
import { ChevronDown, ChevronRight, Loader2, LogIn, LogOut, Pencil, Plus, ShieldAlert, Trash2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  getRegistroActividad,
  getResumenAccesos,
  getUsuariosParaFiltro,
  type FilaActividad,
  type ResumenAcceso,
} from "@/app/actions/registro-actividad-actions"

const TABLAS: Record<string, string> = {
  albaranes: "Albaranes",
  pedidos: "Pedidos",
  reservas: "Reservas",
  articulos: "Artículos",
  entidades_articulos: "Unidades de artículo",
  clientes: "Clientes",
  proveedores: "Proveedores",
  facturas: "Facturas",
  usuarios_sistema: "Usuarios",
  extras_pedido: "Extras de pedido",
  extras_reserva: "Extras de reserva",
}

const TIPOS: Record<string, { texto: string; clase: string; icono: any }> = {
  login: { texto: "Entrada", clase: "bg-green-100 text-green-800", icono: LogIn },
  logout: { texto: "Salida", clase: "bg-gray-100 text-gray-700", icono: LogOut },
  login_fallido: { texto: "Acceso fallido", clase: "bg-red-100 text-red-800", icono: ShieldAlert },
  crear: { texto: "Creó", clase: "bg-blue-100 text-blue-800", icono: Plus },
  editar: { texto: "Editó", clase: "bg-amber-100 text-amber-800", icono: Pencil },
  eliminar: { texto: "Eliminó", clase: "bg-red-100 text-red-800", icono: Trash2 },
}

const hora = (iso: string) =>
  iso ? new Date(iso).toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"
const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })

function dispositivo(ua: string | null): string {
  if (!ua) return ""
  const os = /iPad/.test(ua) ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : ""
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : ""
  return [nav, os].filter(Boolean).join(" · ")
}

export function RegistroActividad() {
  const [desde, setDesde] = useState(hoyMadridCliente())
  const [hasta, setHasta] = useState(hoyMadridCliente())
  const [usuarioId, setUsuarioId] = useState("")
  const [grupo, setGrupo] = useState<"todo" | "accesos" | "ediciones">("todo")
  const [busqueda, setBusqueda] = useState("")
  const [ocultarSistema, setOcultarSistema] = useState(true)
  const [usuarios, setUsuarios] = useState<{ id: string; nombre: string }[]>([])
  const [filas, setFilas] = useState<FilaActividad[]>([])
  const [resumen, setResumen] = useState<ResumenAcceso[]>([])
  const [pagina, setPagina] = useState(0)
  const [hayMas, setHayMas] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)

  const cargar = useCallback(
    async (pag: number) => {
      setCargando(true)
      setError(null)
      const r = await getRegistroActividad({ desde, hasta, usuarioId: usuarioId || undefined, grupo, busqueda, ocultarSistema, pagina: pag })
      setCargando(false)
      if (!r.success) {
        setError(r.error || "No se pudo cargar")
        return
      }
      setFilas((prev) => (pag === 0 ? r.data || [] : [...prev, ...(r.data || [])]))
      setHayMas(!!r.hayMas)
      setPagina(pag)
    },
    [desde, hasta, usuarioId, grupo, busqueda, ocultarSistema],
  )

  useEffect(() => {
    getUsuariosParaFiltro().then(setUsuarios)
  }, [])

  useEffect(() => {
    cargar(0)
    getResumenAccesos(desde).then((r) => r.success && setResumen(r.data || []))
  }, [cargar, desde])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Quién ha entrado</CardTitle>
          <CardDescription>Accesos del día {desde.split("-").reverse().join("/")} (hora de Madrid)</CardDescription>
        </CardHeader>
        <CardContent>
          {resumen.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nadie ha iniciado sesión ese día (o aún no hay datos).</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {resumen.map((r) => (
                <div key={r.usuario_id} className="rounded-lg border p-3 text-sm">
                  <div className="font-semibold">{r.nombre}</div>
                  <div className="text-xs text-muted-foreground">{r.username}</div>
                  <div className="mt-1">
                    Primera entrada <b>{hora(r.primerAcceso)}</b> · última <b>{hora(r.ultimoAcceso)}</b>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {r.accesos} accesos · {r.ediciones} ediciones
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Registro de actividad</CardTitle>
          <CardDescription>Entradas, salidas y cambios hechos por cada usuario. Solo lo ven los administradores.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs">
              Desde
              <Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="mt-1 h-9 w-40" />
            </label>
            <label className="text-xs">
              Hasta
              <Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="mt-1 h-9 w-40" />
            </label>
            <label className="text-xs">
              Usuario
              <select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} className="mt-1 h-9 rounded-md border bg-background px-2 text-sm">
                <option value="">Todos</option>
                {usuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Qué
              <select value={grupo} onChange={(e) => setGrupo(e.target.value as any)} className="mt-1 h-9 rounded-md border bg-background px-2 text-sm">
                <option value="todo">Todo</option>
                <option value="accesos">Solo accesos</option>
                <option value="ediciones">Solo ediciones</option>
              </select>
            </label>
            <label className="text-xs">
              Buscar
              <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Tabla, id, usuario…" className="mt-1 h-9 w-48" />
            </label>
            <label className="flex items-center gap-2 pb-2 text-xs">
              <input type="checkbox" checked={ocultarSistema} onChange={(e) => setOcultarSistema(e.target.checked)} />
              Ocultar tareas del sistema
            </label>
          </div>

          {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs">
                <tr>
                  <th className="p-2">Fecha y hora</th>
                  <th className="p-2">Usuario</th>
                  <th className="p-2">Acción</th>
                  <th className="p-2">Qué</th>
                  <th className="p-2">Desde</th>
                  <th className="w-8 p-2" />
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => {
                  const t = TIPOS[f.tipo] || { texto: f.tipo, clase: "bg-gray-100", icono: Pencil }
                  const Icono = t.icono
                  const detalle = f.cambios && Object.keys(f.cambios).length > 0
                  return (
                    <Fragment key={f.id}>
                      <tr className="border-t align-top">
                        <td className="whitespace-nowrap p-2">{fechaHora(f.creado_en)}</td>
                        <td className="p-2">
                          <div className="font-medium">{f.usuario_nombre || f.username || "Sistema"}</div>
                          {f.username && f.usuario_nombre && <div className="text-xs text-muted-foreground">{f.username}</div>}
                        </td>
                        <td className="p-2">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${t.clase}`}>
                            <Icono className="h-3 w-3" />
                            {t.texto}
                          </span>
                        </td>
                        <td className="p-2">
                          {f.tabla ? (
                            <>
                              <Badge variant="secondary">{TABLAS[f.tabla] || f.tabla}</Badge>
                              {f.registro_id && <span className="ml-2 font-mono text-xs text-muted-foreground">{f.registro_id.slice(0, 36)}</span>}
                            </>
                          ) : (
                            <span className="text-muted-foreground">{f.resumen}</span>
                          )}
                        </td>
                        <td className="p-2 text-xs text-muted-foreground">
                          {f.ip || "—"}
                          <div>{dispositivo(f.user_agent)}</div>
                        </td>
                        <td className="p-2">
                          {detalle && (
                            <button type="button" onClick={() => setAbierta(abierta === f.id ? null : f.id)} aria-label="Ver detalle">
                              {abierta === f.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </button>
                          )}
                        </td>
                      </tr>
                      {abierta === f.id && detalle && (
                        <tr className="bg-muted/30">
                          <td colSpan={6} className="p-3">
                            <p className="mb-1 text-xs text-muted-foreground">{f.resumen}</p>
                            {f.cambios?.campos && (
                              <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                                {Object.entries(f.cambios.campos as Record<string, unknown>).map(([k, v]) => (
                                  <div key={k} className="flex gap-2">
                                    <dt className="font-mono font-semibold">{k}:</dt>
                                    <dd className="break-all">{typeof v === "string" ? v : JSON.stringify(v)}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                            {f.cambios?.filas && <p className="mt-1 text-xs">Filas afectadas: {f.cambios.filas}</p>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
                {filas.length === 0 && !cargando && !error && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No hay actividad con estos filtros.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center gap-3">
            {cargando && <Loader2 className="h-4 w-4 animate-spin" />}
            {hayMas && !cargando && (
              <Button variant="outline" size="sm" onClick={() => cargar(pagina + 1)}>
                Cargar más
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function hoyMadridCliente(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
}

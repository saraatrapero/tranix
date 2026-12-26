"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Loader2, MapPin, Phone, Route, Sparkles, UserCheck } from "lucide-react"
import { getServicios, planificarRuta, getCobrosConductor, asignarConductor, asignarFechaServicio, getAvisosConductor, marcarAvisoLeido, type AvisoConductor, type Servicio, type PlanRuta, type CobroCliente } from "@/app/actions/servicios-actions"
import { getUsuariosPorRol } from "@/app/actions/admin-usuarios-actions"

const CLAVE_COPIA = "tranix.servicios.ultimaCopia"

type Vista = "dia" | "semana" | "mes" | "anio" | "rango"
type Filtro = "todos" | "realizado" | "pendiente" | "futuro" | "sin_fecha"

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const desdeISO = (s: string) => new Date(`${s}T12:00:00`)
const fechaLarga = (s: string) => desdeISO(s).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" })

function rangoDe(vista: Vista, ancla: string, d1: string, d2: string): [string, string] {
  const a = desdeISO(ancla)
  if (vista === "dia") return [ancla, ancla]
  if (vista === "semana") {
    const lun = new Date(a)
    lun.setDate(a.getDate() - ((a.getDay() + 6) % 7))
    const dom = new Date(lun)
    dom.setDate(lun.getDate() + 6)
    return [iso(lun), iso(dom)]
  }
  if (vista === "mes") return [iso(new Date(a.getFullYear(), a.getMonth(), 1)), iso(new Date(a.getFullYear(), a.getMonth() + 1, 0))]
  if (vista === "anio") return [`${a.getFullYear()}-01-01`, `${a.getFullYear()}-12-31`]
  return d1 <= d2 ? [d1, d2] : [d2, d1]
}

function mover(vista: Vista, ancla: string, sentido: number): string {
  const a = desdeISO(ancla)
  if (vista === "dia") a.setDate(a.getDate() + sentido)
  else if (vista === "semana") a.setDate(a.getDate() + 7 * sentido)
  else if (vista === "mes") a.setMonth(a.getMonth() + sentido)
  else if (vista === "anio") a.setFullYear(a.getFullYear() + sentido)
  return iso(a)
}

const colorCat: Record<string, string> = {
  realizado: "bg-green-100 text-green-800",
  pendiente: "bg-orange-100 text-orange-800",
  futuro: "bg-blue-100 text-blue-800",
  sin_fecha: "bg-gray-200 text-gray-800",
}
const labelTipo: Record<string, string> = { entrega: "ENTREGA", recogida: "RECOGIDA / RETIRADA", limpieza: "LIMPIEZA" }
const colorTipo: Record<string, string> = {
  entrega: "bg-sky-600 text-white",
  recogida: "bg-violet-600 text-white",
  limpieza: "bg-teal-600 text-white",
}
const labelCat: Record<string, string> = { realizado: "Realizado", pendiente: "Pendiente", futuro: "Futuro", sin_fecha: "Sin fecha" }

export function ServiciosPanel() {
  const hoy = iso(new Date())
  const [vista, setVista] = useState<Vista>("semana")
  const [ancla, setAncla] = useState(hoy)
  const [d1, setD1] = useState(hoy)
  const [d2, setD2] = useState(hoy)
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const [conductor, setConductor] = useState("todos")
  const [conductores, setConductores] = useState<any[]>([])
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [restringido, setRestringido] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [copiaSinConexion, setCopiaSinConexion] = useState<string | null>(null)
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [version, setVersion] = useState(0)
  const [aviso, setAviso] = useState("")

  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [incluirPedido, setIncluirPedido] = useState(false)
  const [asignando, setAsignando] = useState(false)

  const asignar = async (ids: string[], conductorId: string) => {
    setAsignando(true)
    try {
      const quitar = conductorId === "ninguno"
      const r = await asignarConductor(ids, quitar ? "" : conductorId, { incluirPedido })
      if (r.success) {
        const n = r.actualizados ?? 0
        const base = quitar ? `Conductor quitado en ${n} servicio(s)` : `${r.conductor || "Conductor"} asignado en ${n} servicio(s)`
        setAviso(r.omitidos ? `${base}. ${r.omitidos} ya estaban entregados y no se han cambiado.` : base)
        setSeleccion(new Set())
        setVersion((v) => v + 1)
      } else setAviso(r.error || "No se pudo asignar")
    } finally {
      setAsignando(false)
    }
  }
  const asignarFecha = async (ids: string[], fecha: string | null) => {
    setAsignando(true)
    try {
      const r = await asignarFechaServicio(ids, fecha)
      if (r.success) {
        const n = r.actualizados ?? 0
        const base = fecha ? `Fecha ${new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES")} puesta en ${n} servicio(s)` : `${n} servicio(s) dejados sin fecha definida`
        setAviso(r.omitidos ? `${base}. ${r.omitidos} ya estaban entregados y no se han cambiado.` : base)
        setSeleccion(new Set())
        setVersion((v) => v + 1)
      } else setAviso(r.error || "No se pudo guardar la fecha")
    } finally {
      setAsignando(false)
    }
  }
  const alternarSel = (id: string) =>
    setSeleccion((x) => {
      const n = new Set(x)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const nombreCond = (c: any) => `${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.username || c.email

  const [desde, hasta] = useMemo(() => rangoDe(vista, ancla, d1, d2), [vista, ancla, d1, d2])

  useEffect(() => {
    let vivo = true
    setCargando(true)
    getServicios(desde, hasta, conductor === "todos" ? undefined : conductor)
      .then((r) => {
        if (!vivo) return
        if (r.success) {
          setServicios(r.servicios)
          setRestringido(r.restringido)
          setError("")
          setCopiaSinConexion(null)
          // Copia para poder consultarlos sin cobertura (solo en este dispositivo)
          try {
            localStorage.setItem(CLAVE_COPIA, JSON.stringify({ desde, hasta, conductor, guardado: new Date().toISOString(), servicios: r.servicios, restringido: r.restringido }))
          } catch {
            /* sin almacenamiento */
          }
        } else setError(r.error || "No se pudieron cargar los servicios")
      })
      .catch(() => {
        if (!vivo) return
        // Sin conexión: se muestran los últimos servicios cargados en este dispositivo
        try {
          const c = JSON.parse(localStorage.getItem(CLAVE_COPIA) || "null")
          if (c?.servicios) {
            setServicios(c.servicios)
            setRestringido(Boolean(c.restringido))
            setCopiaSinConexion(c.guardado)
            setError("")
            return
          }
        } catch {
          /* sin copia */
        }
        setError("No se pudieron cargar los servicios")
      })
      .finally(() => vivo && setCargando(false))
    return () => {
      vivo = false
    }
  }, [desde, hasta, conductor, version])

  useEffect(() => {
    getUsuariosPorRol("conductor")
      .then((r: any) => setConductores(r?.data || []))
      .catch(() => {})
  }, [])

  const cuentas = useMemo(
    () => ({
      todos: servicios.length,
      realizado: servicios.filter((s) => s.categoria === "realizado").length,
      pendiente: servicios.filter((s) => s.categoria === "pendiente").length,
      futuro: servicios.filter((s) => s.categoria === "futuro").length,
      sin_fecha: servicios.filter((s) => s.sinFecha).length,
      sinConductor: servicios.filter((s) => s.categoria !== "realizado" && !s.conductorId).length,
      sinDireccion: servicios.filter((s) => s.categoria !== "realizado" && s.sinDireccion).length,
    }),
    [servicios],
  )

  const visibles = servicios.filter((s) => (filtro === "todos" ? true : s.categoria === filtro))
  const sinFechaLista = visibles.filter((s) => s.sinFecha)
  const porDia = useMemo(() => {
    const m = new Map<string, Servicio[]>()
    for (const s of visibles) if (!s.sinFecha) m.set(s.fecha, [...(m.get(s.fecha) || []), s])
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [visibles])

  const fila = (s: Servicio) => (
                  <div key={s.id} className="py-3 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!restringido && s.categoria !== "realizado" && (
                        <input type="checkbox" aria-label="Seleccionar servicio" checked={seleccion.has(s.id)} onChange={() => alternarSel(s.id)} />
                      )}
                      <Badge variant="outline" className={`${s.servicioClase} font-semibold`}>{s.servicioEmoji} {s.servicioDetalle}</Badge>
                      <Badge className={colorCat[s.categoria]}>{labelCat[s.categoria]}</Badge>
                      {s.horario && <span className="text-sm font-medium">{s.horario}</span>}
                      {s.numeroAlbaran && <span className="text-xs text-gray-500">Albarán {s.numeroAlbaran}</span>}
                      {s.numeroPedido && <span className="text-xs text-gray-500">Pedido {s.numeroPedido}</span>}
                    </div>
                    <p className="text-sm font-medium">{s.cliente}{s.evento ? <span className="font-normal text-gray-500"> · {s.evento}</span> : null}</p>
                    {s.direccion ? (
                      <a className="text-sm text-blue-700 flex items-center gap-1" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.direccion)}`}>
                        <MapPin className="w-3 h-3 shrink-0" /> <span><span className="text-gray-500">{s.tipo === "recogida" ? "Recoger en: " : s.tipo === "limpieza" ? "Limpiar en: " : "Entregar en: "}</span>{s.direccion}</span>
                      </a>
                    ) : (
                      <p className="text-sm text-red-700 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" /> Sin dirección de entrega
                        {!restringido && <a className="underline ml-1" href={`/facturacion/albaran/editar/${s.id}`}>Añadir</a>}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                      <span className={s.conductorId ? "" : "text-amber-700 font-medium"}>Conductor: {s.conductor}</span>
                      {s.telefono && (
                        <a className="flex items-center gap-1 text-blue-700" href={`tel:${s.telefono}`}><Phone className="w-3 h-3" /> {s.telefono}</a>
                      )}
                    </div>
                    {!restringido && s.categoria !== "realizado" && (
                      <Select value="" onValueChange={(v) => asignar([s.id], v)} disabled={asignando}>
                        <SelectTrigger className="w-56 h-8 bg-white text-xs"><SelectValue placeholder={s.conductorId ? "Cambiar conductor" : "Asignar conductor"} /></SelectTrigger>
                        <SelectContent>
                          {conductores.map((c) => (<SelectItem key={c.id} value={c.id}>{nombreCond(c)}</SelectItem>))}
                          {s.conductorId && <SelectItem value="ninguno">Quitar conductor</SelectItem>}
                        </SelectContent>
                      </Select>
                    )}
                    {!restringido && s.categoria !== "realizado" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-gray-500">Fecha:</span>
                        <Input
                          type="date"
                          key={`${s.id}-${s.fecha}`}
                          defaultValue={s.fecha}
                          disabled={asignando}
                          onChange={(e) => e.target.value && asignarFecha([s.id], e.target.value)}
                          className="w-40 h-8 bg-white text-xs"
                        />
                        {s.sinFecha ? <span className="text-xs text-amber-700 font-medium">Sin definir</span> : (
                          <Button size="sm" variant="outline" className="h-8 text-xs" disabled={asignando} onClick={() => asignarFecha([s.id], null)}>Dejar sin definir</Button>
                        )}
                      </div>
                    )}
                    {s.categoria !== "realizado" && (
                      <Button asChild size="sm" variant="outline" className="mt-1">
                        <a href={`/facturacion/albaran/firmar/${s.id}`}>{s.tipo === "recogida" ? "Confirmar recogida y firma" : s.tipo === "limpieza" ? "Confirmar limpieza y firma" : "Confirmar entrega y firma"}</a>
                      </Button>
                    )}
                  </div>
  )

  const alternar = (k: string) =>
    setAbiertos((x) => {
      const n = new Set(x)
      n.has(k) ? n.delete(k) : n.add(k)
      return n
    })
  const abiertoDia = (k: string) => vista === "dia" || abiertos.has(k)

  const titulo =
    vista === "dia" ? fechaLarga(ancla) : vista === "anio" ? `Año ${desdeISO(ancla).getFullYear()}` : vista === "mes" ? desdeISO(ancla).toLocaleDateString("es-ES", { month: "long", year: "numeric" }) : `${desdeISO(desde).toLocaleDateString("es-ES")} – ${desdeISO(hasta).toLocaleDateString("es-ES")}`

  return (
    <div className="space-y-4">
      <Card className="bg-white">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={vista} onValueChange={(v) => setVista(v as Vista)}>
              <SelectTrigger className="w-36 bg-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dia">Día</SelectItem>
                <SelectItem value="semana">Semana</SelectItem>
                <SelectItem value="mes">Mes</SelectItem>
                <SelectItem value="anio">Año</SelectItem>
                <SelectItem value="rango">Rango</SelectItem>
              </SelectContent>
            </Select>
            {vista === "rango" ? (
              <div className="flex items-center gap-2">
                <Input type="date" value={d1} onChange={(e) => setD1(e.target.value)} className="w-40 bg-white" />
                <span>–</span>
                <Input type="date" value={d2} onChange={(e) => setD2(e.target.value)} className="w-40 bg-white" />
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <Button size="icon" variant="outline" onClick={() => setAncla(mover(vista, ancla, -1))}><ChevronLeft className="w-4 h-4" /></Button>
                <Input type="date" value={ancla} onChange={(e) => e.target.value && setAncla(e.target.value)} className="w-40 bg-white" />
                <Button size="icon" variant="outline" onClick={() => setAncla(mover(vista, ancla, 1))}><ChevronRight className="w-4 h-4" /></Button>
                <Button variant="outline" onClick={() => setAncla(hoy)}>Hoy</Button>
              </div>
            )}
            {!restringido && (
              <Select value={conductor} onValueChange={setConductor}>
                <SelectTrigger className="w-48 bg-white"><SelectValue placeholder="Conductor" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos los conductores</SelectItem>
                  <SelectItem value="sin">Sin asignar</SelectItem>
                  {conductores.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{nombreCond(c)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          {aviso && <p className="text-xs text-green-700">{aviso}</p>}
          <p className="text-sm font-medium capitalize">{titulo}{restringido ? " · mis servicios" : ""}</p>
          <div className="flex flex-wrap gap-2">
            {(["todos", "pendiente", "futuro", "sin_fecha", "realizado"] as Filtro[]).map((f) => (
              <Button key={f} size="sm" variant={filtro === f ? "default" : "outline"} onClick={() => setFiltro(f)}>
                {f === "todos" ? "Todos" : f === "pendiente" ? "Pendientes" : f === "futuro" ? "Futuros" : f === "sin_fecha" ? "Sin fecha" : "Realizados"} ({cuentas[f]})
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {!restringido && (cuentas.sinConductor > 0 || cuentas.sinDireccion > 0) && (
        <Card className="bg-amber-50 border-amber-300">
          <CardContent className="p-3 flex flex-wrap items-center gap-3 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {cuentas.sinConductor > 0 && (
              <span className="flex items-center gap-2">
                <b>{cuentas.sinConductor}</b> servicio(s) pendientes sin conductor
                {conductor !== "sin" && <Button size="sm" variant="outline" onClick={() => setConductor("sin")}>Ver solo sin asignar</Button>}
              </span>
            )}
            {cuentas.sinDireccion > 0 && <span><b>{cuentas.sinDireccion}</b> sin dirección de entrega (usa «Añadir» en cada servicio para editar el albarán)</span>}
          </CardContent>
        </Card>
      )}

      {!restringido && seleccion.size > 0 && (
        <Card className="bg-blue-50 border-blue-300 sticky top-2 z-10">
          <CardContent className="p-3 flex flex-wrap items-center gap-2 text-sm">
            <UserCheck className="w-4 h-4" />
            <b>{seleccion.size}</b> seleccionado(s) · asignar a:
            <Select value="" onValueChange={(v) => asignar([...seleccion], v)} disabled={asignando}>
              <SelectTrigger className="w-48 bg-white"><SelectValue placeholder="Elegir conductor" /></SelectTrigger>
              <SelectContent>
                {conductores.map((c) => (<SelectItem key={c.id} value={c.id}>{nombreCond(c)}</SelectItem>))}
                <SelectItem value="ninguno">Quitar conductor</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-1 text-xs text-gray-700">
              <input type="checkbox" checked={incluirPedido} onChange={(e) => setIncluirPedido(e.target.checked)} />
              También entrega/recogida del mismo pedido
            </label>
            <span className="text-gray-600">· fecha:</span>
            <Input type="date" className="w-40 h-9 bg-white" disabled={asignando} onChange={(e) => e.target.value && asignarFecha([...seleccion], e.target.value)} />
            <Button size="sm" variant="outline" disabled={asignando} onClick={() => asignarFecha([...seleccion], null)}>Sin definir</Button>
            <Button size="sm" variant="ghost" onClick={() => setSeleccion(new Set())}>Limpiar selección</Button>
          </CardContent>
        </Card>
      )}

      <AvisosConductor />

      <CobrosConductor restringido={restringido} conductorSel={conductor} />

      <AgenteRuta restringido={restringido} conductores={conductores} conductorSel={conductor} fechaInicial={vista === "dia" ? ancla : hoy} />

      {error && <p className="text-sm text-red-600">{error}</p>}
      {copiaSinConexion && (
        <p className="rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">
          Sin conexión: estás viendo los servicios guardados el {new Date(copiaSinConexion).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Las firmas y los cambios necesitan cobertura.
        </p>
      )}
      {cargando && <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando servicios...</p>}
      {!cargando && !error && porDia.length === 0 && sinFechaLista.length === 0 && <p className="text-sm text-gray-500">No hay servicios en este periodo.</p>}

      {sinFechaLista.length > 0 && (
        <Card className="bg-white border-gray-300">
          <CardContent className="p-4">
            <p className="font-semibold">Sin fecha definida ({sinFechaLista.length})</p>
            <p className="text-xs text-gray-500">Servicios a los que aún no se ha puesto día. Elige la fecha cuando se sepa.</p>
            <div className="mt-3 divide-y">{sinFechaLista.map((s) => fila(s))}</div>
          </CardContent>
        </Card>
      )}

      {porDia.map(([fecha, lista]) => (
        <Card key={fecha} className="bg-white">
          <CardContent className="p-4">
            <button type="button" onClick={() => alternar(fecha)} className="flex w-full items-center justify-between text-left">
              <span className="font-semibold capitalize">{fechaLarga(fecha)}</span>
              <span className="flex items-center gap-2 text-sm text-gray-500">
                {lista.length} {lista.length === 1 ? "servicio" : "servicios"}
                {abiertoDia(fecha) ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>
            {abiertoDia(fecha) && !restringido && lista.some((s) => s.categoria !== "realizado") && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <button type="button" className="text-blue-700 underline text-xs" onClick={() => setSeleccion((x) => { const n = new Set(x); lista.filter((s) => s.categoria !== "realizado").forEach((s) => n.add(s.id)); return n })}>Seleccionar el día</button>
                <span className="text-gray-600">Asignar todo el día a:</span>
                <Select value="" onValueChange={(v) => asignar(lista.filter((s) => s.categoria !== "realizado").map((s) => s.id), v)}>
                  <SelectTrigger className="w-48 bg-white"><SelectValue placeholder="Elegir conductor" /></SelectTrigger>
                  <SelectContent>
                    {conductores.map((c) => (<SelectItem key={c.id} value={c.id}>{nombreCond(c)}</SelectItem>))}
                    <SelectItem value="ninguno">Quitar conductor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {abiertoDia(fecha) && (
              <div className="mt-3 divide-y">
                {lista.map((s) => fila(s))}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function AgenteRuta({ restringido, conductores, conductorSel, fechaInicial }: { restringido: boolean; conductores: any[]; conductorSel: string; fechaInicial: string }) {
  const [abierto, setAbierto] = useState(false)
  const [fecha, setFecha] = useState(fechaInicial)
  const [salida, setSalida] = useState("08:00")
  const [cond, setCond] = useState(conductorSel)
  const [plan, setPlan] = useState<PlanRuta | null>(null)
  const [cargando, setCargando] = useState(false)

  useEffect(() => setCond(conductorSel), [conductorSel])

  const calcular = async () => {
    setCargando(true)
    setPlan(null)
    try {
      setPlan(await planificarRuta(fecha, restringido || cond === "todos" ? undefined : cond, salida))
    } catch {
      setPlan({ success: false, error: "No se pudo planificar la ruta" })
    } finally {
      setCargando(false)
    }
  }

  return (
    <Card className="bg-white">
      <button type="button" onClick={() => setAbierto(!abierto)} className="flex w-full items-center justify-between p-4 text-left">
        <span className="flex items-center gap-2 font-semibold"><Route className="w-4 h-4" /> Ruta óptima del día (agente)</span>
        {abierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {abierto && (
        <CardContent className="space-y-3 pt-0">
          <p className="text-xs text-gray-500">Ordena las entregas y recogidas pendientes según su hora, la distancia por carretera y el tráfico previsto a cada hora.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} className="w-40 bg-white" />
            <label className="text-sm flex items-center gap-1">Salida <Input type="time" value={salida} onChange={(e) => setSalida(e.target.value)} className="w-28 bg-white" /></label>
            {!restringido && (
              <Select value={cond} onValueChange={setCond}>
                <SelectTrigger className="w-48 bg-white"><SelectValue placeholder="Conductor" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos los servicios</SelectItem>
                  {conductores.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{`${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.username || c.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button onClick={calcular} disabled={cargando}>
              {cargando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />} Planificar ruta
            </Button>
          </div>

          {plan && !plan.success && <p className="text-sm text-red-600">{plan.error}</p>}
          {plan?.success && (
            <div className="space-y-3">
              {(plan.paradas?.length ?? 0) > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-sm">
                  <div className="rounded border bg-gray-50 p-2"><p className="text-xs text-gray-500">Salida → regreso</p><b>{plan.salida} → {plan.regreso}</b></div>
                  <div className="rounded border bg-gray-50 p-2"><p className="text-xs text-gray-500">Distancia</p><b>{plan.kmTotal} km</b></div>
                  <div className="rounded border bg-gray-50 p-2"><p className="text-xs text-gray-500">Duración</p><b>{Math.floor((plan.minutosTotal || 0) / 60)} h {(plan.minutosTotal || 0) % 60} min</b></div>
                  <div className="rounded border bg-gray-50 p-2"><p className="text-xs text-gray-500">Paradas</p><b>{plan.paradas?.length}</b></div>
                </div>
              )}
              {plan.ajustadoPorIA && <p className="text-xs text-purple-700">El agente ha ajustado el orden respecto al cálculo base.</p>}
              {plan.avisos?.map((a, i) => <p key={i} className="text-sm text-orange-700">⚠ {a}</p>)}
              <ol className="space-y-2">
                {plan.paradas?.map((p) => (
                  <li key={p.servicioId} className="rounded border p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{p.orden}.</b> <span className="font-semibold">{p.llegada}</span>
                      <Badge className={colorTipo[p.tipo]}>{labelTipo[p.tipo]}</Badge>
                      {p.ventana && <span className="text-xs text-gray-500">hora pedida {p.ventana}</span>}
                      {p.tardeMin > 0 && <Badge className="bg-red-100 text-red-800">{p.tardeMin} min tarde</Badge>}
                      {p.esperaMin > 0 && <span className="text-xs text-gray-500">espera {p.esperaMin} min</span>}
                    </div>
                    <p className="font-medium">{p.cliente}</p>
                    <p className="text-gray-600">{p.direccion}</p>
                    <p className="text-xs text-gray-500">{p.tramoKm} km · {p.tramoMin} min de viaje</p>
                    {p.direccion && (
                      <a className="mt-1 inline-block text-xs font-medium text-blue-700 underline" href={`https://waze.com/ul?q=${encodeURIComponent(p.direccion)}&navigate=yes`} target="_blank" rel="noreferrer">Navegar con Waze</a>
                    )}
                  </li>
                ))}
              </ol>
              {plan.sinLocalizar && plan.sinLocalizar.length > 0 && (
                <div className="text-sm text-gray-600">
                  <p className="font-medium">Sin localizar (revisa la dirección):</p>
                  {plan.sinLocalizar.map((p) => <p key={p.servicioId}>{p.cliente} · {p.direccion || "sin dirección"}</p>)}
                </div>
              )}
              {plan.consejos?.map((c, i) => <p key={i} className="text-sm text-gray-700">💡 {c}</p>)}
              {plan.mapsUrl && (plan.paradas?.length ?? 0) > 0 && (
                <Button asChild variant="outline"><a href={plan.mapsUrl} target="_blank" rel="noreferrer">Abrir ruta en Google Maps</a></Button>
              )}
              <p className="text-xs text-gray-400">El tráfico se estima por franja horaria (horas punta de Madrid), no en tiempo real. {plan.usaIA ? "" : "Sin IA configurada: solo cálculo automático."}</p>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}

const eur = (n: number) => `€${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function CobrosConductor({ restringido, conductorSel }: { restringido: boolean; conductorSel: string }) {
  const [abierto, setAbierto] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof getCobrosConductor>> | null>(null)
  const [verCliente, setVerCliente] = useState<string | null>(null)

  const cargar = async () => {
    setCargando(true)
    try {
      setDatos(await getCobrosConductor(conductorSel === "todos" ? undefined : conductorSel))
    } catch {
      setDatos({ success: false, error: "No se pudieron cargar los cobros" })
    } finally {
      setCargando(false)
    }
  }
  const alternar = () => {
    const a = !abierto
    setAbierto(a)
    if (a && !datos) cargar()
  }

  return (
    <Card className="bg-white">
      <button type="button" onClick={alternar} className="flex w-full items-center justify-between p-4 text-left">
        <span className="font-semibold">{restringido ? "Mis cobros y deudas de clientes" : "Cobros y deudas de los clientes de estos servicios"}</span>
        {abierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {abierto && (
        <CardContent className="space-y-3 pt-0">
          {cargando && <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando...</p>}
          {datos && !datos.success && <p className="text-sm text-red-600">{datos.error}</p>}
          {datos?.success && (
            <>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded border bg-gray-50 p-2"><p className="text-xs text-gray-500">Pendiente de cobro</p><b>{eur(datos.totalPendiente || 0)}</b></div>
                <div className="rounded border bg-gray-50 p-2"><p className="text-xs text-gray-500">Vencido</p><b className={(datos.totalVencido || 0) > 0 ? "text-red-600" : ""}>{eur(datos.totalVencido || 0)}</b></div>
              </div>
              {(datos.clientes?.length ?? 0) === 0 && <p className="text-sm text-gray-500">Tus clientes no tienen deuda pendiente.</p>}
              {datos.clientes?.map((c: CobroCliente) => (
                <div key={c.clienteId} className="rounded border p-3 text-sm">
                  <button type="button" className="flex w-full justify-between gap-2 text-left" onClick={() => setVerCliente(verCliente === c.clienteId ? null : c.clienteId)}>
                    <span className="font-medium truncate">{c.cliente}</span>
                    <span className="shrink-0"><b>{eur(c.pendiente)}</b>{c.vencido > 0 && <span className="text-red-600 text-xs ml-2">{eur(c.vencido)} vencido</span>}</span>
                  </button>
                  {c.telefono && <a className="text-xs text-blue-700" href={`tel:${c.telefono}`}>{c.telefono}</a>}
                  {verCliente === c.clienteId && (
                    <div className="mt-2 divide-y">
                      {c.facturas.map((f) => (
                        <div key={f.id} className="flex justify-between py-1 text-xs">
                          <span>{f.numero} · vence {f.vencimiento ? new Date(f.vencimiento).toLocaleDateString("es-ES") : "-"}</span>
                          <b className={f.vencida ? "text-red-600" : ""}>{eur(f.total)}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {(datos.cobradasRecientes?.length ?? 0) > 0 && (
                <div>
                  <p className="text-sm font-medium mb-1">Cobradas en los últimos 90 días</p>
                  {datos.cobradasRecientes?.map((f, i) => (
                    <div key={i} className="flex justify-between text-xs py-0.5"><span>{f.numero} · {f.cliente}</span><b className="text-green-700">{eur(f.total)}</b></div>
                  ))}
                </div>
              )}
            </>
          )}
        </CardContent>
      )}
    </Card>
  )
}

function AvisosConductor() {
  const [avisos, setAvisos] = useState<AvisoConductor[]>([])
  const cargar = () => getAvisosConductor().then((r) => setAvisos(r.avisos)).catch(() => {})
  useEffect(() => {
    cargar()
    const t = setInterval(cargar, 60000)
    return () => clearInterval(t)
  }, [])
  if (avisos.length === 0) return null
  return (
    <Card className="bg-orange-50 border-orange-300">
      <CardContent className="p-4 space-y-3">
        <p className="font-semibold text-orange-900">Avisos ({avisos.length})</p>
        {avisos.map((a) => (
          <div key={a.id} className="text-sm space-y-2">
            <p>{a.mensaje}</p>
            <p className="text-xs text-gray-500">{new Date(a.fecha).toLocaleString("es-ES")}</p>
            <div className="flex flex-wrap gap-2">
              {a.albaranId && (
                <Button asChild size="sm"><a href={`/facturacion/albaran/firmar/${a.albaranId}`}>Abrir firma y generar QR nuevo</a></Button>
              )}
              <Button size="sm" variant="outline" onClick={() => marcarAvisoLeido(a.id).then(cargar)}>Entendido</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

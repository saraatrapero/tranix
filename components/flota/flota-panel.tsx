"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, RefreshCw, Bell, Check, Sparkles, Plus, Pencil, Trash2, Copy } from "lucide-react"
import {
  getPosicionesVivo, getFlotaEstado, getHistorial, getAlertas, marcarAlertas, listarVehiculos, guardarVehiculo, eliminarVehiculo, listarConductores,
  crearEnlaceSeguimiento, getConfigFlota, guardarConfigFlota, evaluarAhora, ejecutarSupervisorIA, getResumenSemana,
  type VehiculoEnVivo, type Alerta, type Vehiculo, type Historial, type InformeIA,
} from "@/app/actions/flota-actions"
import type { Marcador } from "./mapa-leaflet"

const Mapa = dynamic(() => import("./mapa-leaflet").then((m) => m.MapaLeaflet), { ssr: false, loading: () => <div className="h-[420px] rounded-lg border grid place-items-center text-sm text-muted-foreground">Cargando mapa…</div> })

type Tab = "vivo" | "pedidos" | "historico" | "alertas" | "vehiculos" | "agentes"
const TABS: { id: Tab; t: string }[] = [
  { id: "vivo", t: "Mapa en vivo" },
  { id: "pedidos", t: "Pedidos" },
  { id: "historico", t: "Histórico" },
  { id: "alertas", t: "Alertas" },
  { id: "vehiculos", t: "Vehículos" },
  { id: "agentes", t: "Agentes" },
]
const COLOR: Record<string, string> = { moviendo: "#16a34a", parado: "#f59e0b", sin_senal: "#dc2626", sin_datos: "#6b7280" }
const TXT: Record<string, string> = { moviendo: "En marcha", parado: "Parado", sin_senal: "Sin señal", sin_datos: "Sin datos" }
const TIPO_ALERTA: Record<string, string> = { retraso: "Retraso", parada_larga: "Parada larga", sin_senal: "Sin señal", exceso_velocidad: "Exceso de velocidad", llegada: "Llegada", sin_destino: "Sin destino" }
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "—")
const hoyISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`)
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

export function FlotaPanel() {
  const [tab, setTab] = useState<Tab>("vivo")
  const [flota, setFlota] = useState<VehiculoEnVivo[]>([])
  const [error, setError] = useState("")
  const [ingesta, setIngesta] = useState(true)
  const [pendientes, setPendientes] = useState(0)
  const [cargando, setCargando] = useState(true)
  const [sel, setSel] = useState<string | null>(null)
  const [actualizado, setActualizado] = useState<Date | null>(null)

  const cargar = useCallback(async () => {
    const r = await getFlotaEstado()
    setError(r.error || "")
    setFlota(r.vehiculos)
    setPendientes(r.pendientes)
    setIngesta(r.ingestaConfigurada)
    setActualizado(new Date())
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
    const t = setInterval(() => {
      if (document.visibilityState === "visible") cargar()
    }, 30000)
    return () => clearInterval(t)
  }, [cargar])

  // Tiempo real: posiciones cada 5 s (consulta ligera) + aviso del navegador ante alertas nuevas
  const prevPend = useRef(0)
  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {})
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return
      try {
        const r = await getPosicionesVivo()
        setFlota((prev) =>
          prev.map((v) => {
            const p = r.pos[v.id]
            if (!p) return v
            const edad = (Date.now() - new Date(p.ts).getTime()) / 60000
            const estado: VehiculoEnVivo["estado"] = edad > r.sinSenalMin ? "sin_senal" : (p.velocidad_kmh ?? 0) > 3 ? "moviendo" : "parado"
            return { ...v, pos: p, estado, edad_min: Math.round(edad) }
          }),
        )
        setActualizado(new Date())
        if (r.pendientes > prevPend.current && prevPend.current >= 0 && typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Flota GPS", { body: `${r.pendientes} alerta(s) pendiente(s)` })
        }
        prevPend.current = r.pendientes
        setPendientes(r.pendientes)
      } catch {}
    }, 5000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((x) => (
          <Button key={x.id} size="sm" variant={tab === x.id ? "default" : "outline"} onClick={() => setTab(x.id)}>
            {x.t}
            {x.id === "alertas" && pendientes > 0 && <span className="ml-2 rounded-full bg-red-600 text-white text-xs px-1.5">{pendientes}</span>}
          </Button>
        ))}
        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          {actualizado && <span>Actualizado {actualizado.toLocaleTimeString("es-ES")}</span>}
          <Button size="sm" variant="ghost" onClick={cargar}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {error && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</div>}
      {!ingesta && !error && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Falta definir la variable <b>GPS_INGEST_SECRET</b> en Vercel: sin ella las balizas no pueden enviar posiciones. Mira la pestaña Vehículos para ver cómo conectarlas.
        </div>
      )}
      {cargando && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Cargando flota…</div>}

      {tab === "vivo" && <Vivo flota={flota} sel={sel} setSel={setSel} />}
      {tab === "pedidos" && <Pedidos flota={flota} />}
      {tab === "historico" && <Historico flota={flota} />}
      {tab === "alertas" && <Alertas onCambio={cargar} />}
      {tab === "vehiculos" && <Vehiculos onCambio={cargar} />}
      {tab === "agentes" && <Agentes onCambio={cargar} />}
    </div>
  )
}

/* ------------------------------ Mapa en vivo ------------------------------ */
function Vivo({ flota, sel, setSel }: { flota: VehiculoEnVivo[]; sel: string | null; setSel: (id: string | null) => void }) {
  const marcadores = useMemo<Marcador[]>(() => {
    const m: Marcador[] = []
    for (const v of flota) {
      if (!v.pos) continue
      m.push({
        id: v.id, lat: v.pos.lat, lng: v.pos.lng, color: COLOR[v.estado], etiqueta: `${v.alias || v.matricula} · ${TXT[v.estado]}`, rumbo: v.estado === "moviendo" ? v.pos.rumbo : null,
        popup: `<b>${esc(v.alias || v.matricula)}</b><br/>${esc(v.matricula)}<br/>${TXT[v.estado]} · ${Math.round(v.pos.velocidad_kmh ?? 0)} km/h<br/>Última posición: ${hhmm(v.pos.ts)}${v.conductor ? `<br/>Conductor: ${esc(v.conductor)}` : ""}`,
      })
      if (sel === v.id) for (const s of v.servicios) if (s.dest && s.estado_gps !== "completado") m.push({ id: "d" + s.albaran_id, lat: s.dest.lat, lng: s.dest.lng, color: "#2563eb", etiqueta: `${s.numero} · ${s.cliente}`, tipo: "destino" })
    }
    return m
  }, [flota, sel])

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="space-y-2 max-h-[560px] overflow-y-auto">
        {flota.length === 0 && <p className="text-sm text-muted-foreground">No hay vehículos. Añade el primero en la pestaña Vehículos.</p>}
        {flota.map((v) => (
          <button key={v.id} onClick={() => setSel(sel === v.id ? null : v.id)} className={`w-full text-left rounded-lg border p-3 hover:bg-muted/50 ${sel === v.id ? "ring-2 ring-primary" : ""}`}>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: COLOR[v.estado] }} />
              <b>{v.alias || v.matricula}</b>
              <span className="text-xs text-muted-foreground">{v.matricula}</span>
              {v.alertas > 0 && <span className="ml-auto text-xs rounded-full bg-red-600 text-white px-1.5">{v.alertas}</span>}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {TXT[v.estado]}
              {v.pos && ` · ${Math.round(v.pos.velocidad_kmh ?? 0)} km/h · hace ${v.edad_min} min`}
              {v.conductor && ` · ${v.conductor}`}
            </div>
            {v.servicios.length > 0 && (
              <div className="text-xs mt-1">
                {v.servicios.filter((s) => s.estado_gps === "completado").length}/{v.servicios.length} servicios hoy
              </div>
            )}
          </button>
        ))}
      </div>
      <Mapa marcadores={marcadores} seleccionado={sel} onSeleccion={(id) => !id.startsWith("d") && setSel(id)} />
    </div>
  )
}

/* ------------------------------ Seguimiento de pedidos ------------------------------ */
function Pedidos({ flota }: { flota: VehiculoEnVivo[] }) {
  const filas = flota.flatMap((v) => v.servicios.map((s) => ({ v, s })))
  const estado = (s: VehiculoEnVivo["servicios"][number]) => (s.estado_gps === "completado" ? (s.firmado ? "Entregado y firmado" : "Completado") : s.estado_gps === "llegado" ? "Ha llegado" : s.estado_gps === "en_ruta" ? "En camino" : s.estado_gps === "sin_destino" ? "Sin dirección localizable" : "Pendiente de salir")
  if (!filas.length) return <p className="text-sm text-muted-foreground">Hoy no hay servicios asignados a conductores con vehículo. Asigna conductor al vehículo (pestaña Vehículos) y conductor al albarán (Servicios).</p>
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>{["Albarán", "Cliente", "Dirección", "Horario", "Vehículo", "Estado", "Llegada prevista", "Cliente"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map(({ v, s }) => (
            <tr key={s.albaran_id} className="border-t">
              <td className="p-2">{s.numero}</td>
              <td className="p-2">{s.cliente}</td>
              <td className="p-2 max-w-[260px] truncate" title={s.direccion}>{s.direccion || "—"}</td>
              <td className="p-2">{s.horario || "—"}</td>
              <td className="p-2">{v.alias || v.matricula}</td>
              <td className="p-2">{estado(s)}</td>
              <td className="p-2">{s.estado_gps === "llegado" || s.estado_gps === "completado" ? (s.llegada_real ? `Llegó ${hhmm(s.llegada_real)}` : "—") : s.eta ? `${hhmm(s.eta)}${s.distancia_m != null ? ` · ${(s.distancia_m / 1000).toFixed(1)} km` : ""}` : "—"}</td>
              <td className="p-2"><Button size="sm" variant="outline" onClick={async () => { const r = await crearEnlaceSeguimiento(s.albaran_id); if (r.success) { const u = window.location.origin + r.ruta; try { await navigator.clipboard.writeText(u) } catch {} window.prompt("Enlace de seguimiento para el cliente (válido 24 h, ya copiado):", u) } }}><Copy className="h-4 w-4 mr-1" /> Enlace</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------ Histórico ------------------------------ */
function Historico({ flota }: { flota: VehiculoEnVivo[] }) {
  const [vid, setVid] = useState("")
  const [dia, setDia] = useState(hoyISO())
  const [h, setH] = useState<(Historial & { error?: string }) | null>(null)
  const [cargando, setCargando] = useState(false)
  const [semana, setSemana] = useState<Awaited<ReturnType<typeof getResumenSemana>>>([])
  useEffect(() => { getResumenSemana().then(setSemana) }, [])
  useEffect(() => { if (!vid && flota[0]) setVid(flota[0].id) }, [flota, vid])

  const ver = async () => {
    if (!vid) return
    setCargando(true)
    setH(await getHistorial(vid, dia))
    setCargando(false)
  }
  const traza = useMemo(() => h?.puntos.map((p) => ({ lat: p.lat, lng: p.lng })) || [], [h])
  const marc = useMemo<Marcador[]>(() => {
    if (!h || !h.puntos.length) return []
    const a = h.puntos[0], b = h.puntos[h.puntos.length - 1]
    return [
      { id: "ini", lat: a.lat, lng: a.lng, color: "#16a34a", etiqueta: `Inicio ${hhmm(a.ts)}`, tipo: "parada" as const },
      { id: "fin", lat: b.lat, lng: b.lng, color: "#dc2626", etiqueta: `Fin ${hhmm(b.ts)}`, tipo: "parada" as const },
      ...h.resumen.paradas.map((p, i) => ({ id: "p" + i, lat: p.lat, lng: p.lng, color: "#f59e0b", etiqueta: `Parada ${dur(p.minutos)} (${hhmm(p.desde)}–${hhmm(p.hasta)})`, tipo: "parada" as const })),
    ]
  }, [h])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={vid} onChange={(e) => setVid(e.target.value)}>
          {flota.map((v) => <option key={v.id} value={v.id}>{v.alias || v.matricula}</option>)}
        </select>
        <Input type="date" value={dia} onChange={(e) => setDia(e.target.value)} className="w-auto" />
        <Button onClick={ver} disabled={cargando || !vid}>{cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ver recorrido"}</Button>
      </div>
      {h?.error && <p className="text-sm text-red-600">{h.error}</p>}
      {h && !h.error && (
        <>
          {h.total === 0 ? <p className="text-sm text-muted-foreground">Sin posiciones ese día.</p> : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
              {[["Distancia", `${h.resumen.km} km`], ["En movimiento", dur(h.resumen.minMovimiento)], ["Parado", dur(h.resumen.minParado)], ["Vel. máxima", `${h.resumen.velMax} km/h`], ["Paradas", String(h.resumen.paradas.length)]].map(([a, b]) => (
                <div key={a} className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">{a}</div><div className="font-semibold">{b}</div></div>
              ))}
            </div>
          )}
          <Mapa marcadores={marc} trazado={traza} altura="460px" />
        </>
      )}
      {semana.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <div className="p-2 text-sm font-medium">Últimos 14 días</div>
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left"><tr>{["Día", "Vehículo", "Km", "En marcha", "Parado", "Vel. máx.", "Paradas"].map((x) => <th key={x} className="p-2 font-medium">{x}</th>)}</tr></thead>
            <tbody>{semana.map((r, i) => <tr key={i} className="border-t"><td className="p-2">{r.dia}</td><td className="p-2">{r.vehiculo}</td><td className="p-2">{r.km}</td><td className="p-2">{dur(r.min_movimiento)}</td><td className="p-2">{dur(r.min_parado)}</td><td className="p-2">{r.vel_max_kmh}</td><td className="p-2">{r.paradas}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ------------------------------ Alertas ------------------------------ */
function Alertas({ onCambio }: { onCambio: () => void }) {
  const [lista, setLista] = useState<Alerta[]>([])
  const [todas, setTodas] = useState(false)
  const cargar = useCallback(async () => setLista(await getAlertas(!todas)), [todas])
  useEffect(() => { cargar() }, [cargar])
  const marcar = async (ids: string[] | "todas") => { await marcarAlertas(ids); await cargar(); onCambio() }
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => setTodas(!todas)}>{todas ? "Ver solo pendientes" : "Ver historial"}</Button>
        <Button size="sm" variant="outline" onClick={() => marcar("todas")}><Check className="h-4 w-4 mr-1" /> Marcar todas atendidas</Button>
      </div>
      {lista.length === 0 && <p className="text-sm text-muted-foreground flex items-center gap-2"><Bell className="h-4 w-4" /> Sin alertas.</p>}
      {lista.map((a) => (
        <div key={a.id} className={`rounded-lg border p-3 flex items-start gap-3 ${a.atendida ? "opacity-60" : ""} ${a.severidad === "critica" ? "border-red-400 bg-red-50" : a.tipo === "llegada" ? "border-green-300 bg-green-50" : ""}`}>
          <div className="flex-1">
            <div className="text-xs text-muted-foreground">{TIPO_ALERTA[a.tipo] || a.tipo} · {a.vehiculo} · {new Date(a.creado_en).toLocaleString("es-ES", { timeZone: "Europe/Madrid" })}</div>
            <div className="text-sm">{a.mensaje}</div>
          </div>
          {!a.atendida && <Button size="sm" variant="ghost" onClick={() => marcar([a.id])}><Check className="h-4 w-4" /></Button>}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------ Vehículos ------------------------------ */
const VACIO = { matricula: "", alias: "", tipo: "camión", marca: "", modelo: "", conductor_id: "", gps_dispositivo_id: "", notas: "" }
function Vehiculos({ onCambio }: { onCambio: () => void }) {
  const [lista, setLista] = useState<Vehiculo[]>([])
  const [cond, setCond] = useState<{ id: string; nombre: string }[]>([])
  const [form, setForm] = useState<(typeof VACIO & { id?: string }) | null>(null)
  const [msg, setMsg] = useState("")
  const [origen, setOrigen] = useState("")
  const cargar = useCallback(async () => { const r = await listarVehiculos(); setLista(r.vehiculos); if (r.error) setMsg(r.error) }, [])
  useEffect(() => { cargar(); listarConductores().then(setCond); setOrigen(window.location.origin) }, [cargar])

  const guardar = async () => {
    if (!form) return
    const r = await guardarVehiculo({ ...form, conductor_id: form.conductor_id || null })
    if (!r.success) return setMsg(r.error || "Error")
    setForm(null); setMsg(""); await cargar(); onCambio()
  }
  const url = `${origen}/api/gps/ingest?key=TU_GPS_INGEST_SECRET`
  const campo = (k: keyof typeof VACIO, label: string, ph = "") => (
    <div><label className="text-xs text-muted-foreground">{label}</label><Input value={(form as any)?.[k] ?? ""} placeholder={ph} onChange={(e) => setForm({ ...form!, [k]: e.target.value })} /></div>
  )
  return (
    <div className="space-y-4">
      <Button size="sm" onClick={() => setForm({ ...VACIO })}><Plus className="h-4 w-4 mr-1" /> Añadir vehículo</Button>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      {form && (
        <div className="rounded-lg border p-4 grid gap-3 md:grid-cols-3">
          {campo("matricula", "Matrícula *", "1234ABC")}
          {campo("alias", "Nombre", "Camión grande 1")}
          {campo("tipo", "Tipo", "camión / furgoneta")}
          {campo("marca", "Marca")}
          {campo("modelo", "Modelo")}
          {campo("gps_dispositivo_id", "ID de la baliza (IMEI)", "356938035643809")}
          <div>
            <label className="text-xs text-muted-foreground">Conductor habitual</label>
            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.conductor_id} onChange={(e) => setForm({ ...form, conductor_id: e.target.value })}>
              <option value="">Sin asignar</option>
              {cond.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">{campo("notas", "Notas")}</div>
          <div className="md:col-span-3 flex gap-2"><Button onClick={guardar}>Guardar</Button><Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button></div>
        </div>
      )}
      <div className="space-y-2">
        {lista.map((v) => (
          <div key={v.id} className="rounded-lg border p-3 flex items-center gap-3 text-sm">
            <div className="flex-1">
              <b>{v.alias || v.matricula}</b> <span className="text-muted-foreground">{v.matricula} {v.tipo ? `· ${v.tipo}` : ""}</span>
              <div className="text-xs text-muted-foreground">Baliza: {v.gps_dispositivo_id || "sin asignar"} · Conductor: {v.conductor || "sin asignar"} {!v.activo && "· INACTIVO"}</div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setForm({ id: v.id, matricula: v.matricula, alias: v.alias || "", tipo: v.tipo || "", marca: v.marca || "", modelo: v.modelo || "", conductor_id: v.conductor_id || "", gps_dispositivo_id: v.gps_dispositivo_id || "", notas: v.notas || "" })}><Pencil className="h-4 w-4" /></Button>
            <Button size="sm" variant="ghost" onClick={async () => { if (confirm(`¿Eliminar ${v.matricula} y todo su histórico GPS?`)) { await eliminarVehiculo(v.id); await cargar(); onCambio() } }}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
      <div className="rounded-lg border p-4 text-sm space-y-2 bg-muted/30">
        <b>Cómo conectar las balizas</b>
        <ol className="list-decimal pl-5 space-y-1">
          <li>En Vercel define la variable <code>GPS_INGEST_SECRET</code> (una clave larga y secreta) y redespliega.</li>
          <li>Configura cada baliza (o tu plataforma Traccar) para enviar a esta dirección, cambiando la clave por la tuya:
            <div className="mt-1 flex items-center gap-2"><code className="break-all bg-background rounded px-2 py-1 border">{url}</code>
              <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(url)}><Copy className="h-4 w-4" /></Button></div>
          </li>
          <li>Formatos admitidos: protocolo OsmAnd (GET con <code>id, lat, lon, timestamp, speed, bearing…</code>), reenvío JSON de Traccar o JSON genérico.</li>
          <li>El <b>ID de la baliza</b> (IMEI) debe coincidir con el campo de cada vehículo.</li>
          <li>Para enlazar pedidos: asigna el conductor al vehículo y el mismo conductor al albarán en Servicios.</li>
        </ol>
        <p className="text-xs text-muted-foreground">Las balizas suelen hablar por TCP, no HTTP: lo habitual es recibirlas en un servidor Traccar (gratuito) y reenviar a esta URL.</p>
      </div>
    </div>
  )
}

/* ------------------------------ Agentes ------------------------------ */
const LABEL: Record<string, string> = {
  velocidad_max_kmh: "Velocidad máxima (km/h)", parada_larga_min: "Parada larga (min)", sin_senal_min: "Sin señal tras (min)", radio_llegada_m: "Radio de llegada (m)",
  hora_limite_entrega: "Hora límite de entrega (HH:MM)", avisos_email: "Avisos por email (1 = sí, 0 = no)", base_lat: "Latitud de la base", base_lng: "Longitud de la base", base_radio_m: "Radio de la base (m)", retencion_dias: "Guardar histórico (días)",
}
function Agentes({ onCambio }: { onCambio: () => void }) {
  const [cfg, setCfg] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState("")
  const [ia, setIa] = useState<InformeIA | null>(null)
  const [iaErr, setIaErr] = useState("")
  const [cargando, setCargando] = useState(false)
  useEffect(() => { getConfigFlota().then(setCfg) }, [])
  return (
    <div className="space-y-5">
      <div className="rounded-lg border p-4 space-y-2">
        <b>Agentes automáticos</b>
        <ul className="text-sm list-disc pl-5 text-muted-foreground">
          <li><b>Llegadas</b>: detecta cuando el camión llega al destino y registra la hora real.</li>
          <li><b>ETA y retrasos</b>: calcula la hora de llegada por carretera y avisa si pasa la hora del cliente o la hora límite.</li>
          <li><b>Paradas largas</b> fuera de base y de destino · <b>Sin señal</b> · <b>Exceso de velocidad</b>.</li>
          <li><b>Resumen diario</b> de km, tiempos y paradas por vehículo, y borrado del histórico antiguo.</li>
        </ul>
        <p className="text-xs text-muted-foreground">Se ejecutan con cada posición recibida y al abrir el mapa. Para vigilancia 24 h aunque no llegue ninguna posición, programa en un servicio gratuito (p. ej. cron-job.org) una llamada cada 5 min a /api/cron/flota con la cabecera Authorization: Bearer TU_CRON_SECRET. Los avisos por email van a los administradores (necesita RESEND_API_KEY).</p>
        <Button size="sm" variant="outline" onClick={async () => { const r = await evaluarAhora(); setMsg(r.mensaje); onCambio() }}>Ejecutar ahora</Button>
        {msg && <p className="text-sm">{msg}</p>}
      </div>

      <div className="rounded-lg border p-4 space-y-3">
        <b>Umbrales</b>
        <div className="grid gap-3 md:grid-cols-3">
          {Object.keys(LABEL).map((k) => (
            <div key={k}><label className="text-xs text-muted-foreground">{LABEL[k]}</label><Input value={cfg[k] ?? ""} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></div>
          ))}
        </div>
        <Button size="sm" onClick={async () => { const r = await guardarConfigFlota(cfg); setMsg(r.success ? "Umbrales guardados" : r.error || "Error") }}>Guardar umbrales</Button>
        <p className="text-xs text-muted-foreground">La base (sede) evita falsas alertas de parada cuando el camión está aparcado en ella.</p>
      </div>

      <div className="rounded-lg border p-4 space-y-3">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4" /><b>Supervisor de flota (IA)</b></div>
        <p className="text-sm text-muted-foreground">Analiza el estado actual de camiones, servicios y alertas y propone prioridades y acciones.</p>
        <Button onClick={async () => { setCargando(true); setIaErr(""); const r = await ejecutarSupervisorIA(); setCargando(false); r.success ? setIa(r.informe!) : setIaErr(r.error || "Error") }} disabled={cargando}>
          {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Analizar flota ahora"}
        </Button>
        {iaErr && <p className="text-sm text-red-600">{iaErr}</p>}
        {ia && (
          <div className="space-y-3 text-sm">
            <p>{ia.resumen}</p>
            {ia.prioridades?.map((p, i) => (
              <div key={i} className={`rounded-md border p-2 ${p.severidad === "alta" ? "border-red-400 bg-red-50" : p.severidad === "media" ? "border-amber-300 bg-amber-50" : ""}`}><b>{p.titulo}</b><div>{p.detalle}</div></div>
            ))}
            {ia.recomendaciones?.length > 0 && <ul className="list-disc pl-5">{ia.recomendaciones.map((r, i) => <li key={i}>{r}</li>)}</ul>}
          </div>
        )}
      </div>
    </div>
  )
}

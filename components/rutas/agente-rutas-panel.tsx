"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Sparkles, Printer, Navigation, Check } from "lucide-react"
import {
  planificarDiaAgente, resumenSemanaAgente, listarConductoresAgente, aplicarRepartoAgente,
  type PlanAgente, type RutaAgente, type DiaSemana,
} from "@/app/actions/agente-rutas-actions"
import type { Marcador } from "@/components/flota/mapa-leaflet"

const Mapa = dynamic(() => import("@/components/flota/mapa-leaflet").then((m) => m.MapaLeaflet), { ssr: false, loading: () => <div className="h-[380px] rounded-lg border grid place-items-center text-sm text-gray-500">Cargando mapa…</div> })

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const lunesDe = (f: string) => {
  const d = new Date(`${f}T12:00:00`)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return iso(d)
}
const sumaDias = (f: string, n: number) => {
  const d = new Date(`${f}T12:00:00`)
  d.setDate(d.getDate() + n)
  return iso(d)
}
const dur = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`
const COLORES = ["#4f46e5", "#16a34a", "#d97706", "#db2777", "#0891b2", "#7c3aed", "#65a30d", "#dc2626"]
const RIESGO = { bajo: "bg-green-100 text-green-800", medio: "bg-amber-100 text-amber-800", alto: "bg-red-100 text-red-800" }
const CARGA = { vacio: "bg-gray-50 text-gray-400", baja: "bg-green-50 text-green-800", media: "bg-amber-50 text-amber-800", alta: "bg-red-50 text-red-800" }
const FUENTE = {
  google: "Tráfico en vivo (Google) combinado con tu histórico",
  aprendido: "Tráfico aprendido de tus propios camiones",
  estimado: "Tráfico estimado por franja horaria (aún hay pocos datos de tu flota)",
}

export function AgenteRutasPanel() {
  const [fecha, setFecha] = useState(iso(new Date()))
  const [conductor, setConductor] = useState("todos")
  const [salida, setSalida] = useState<"auto" | string>("auto")
  const [modo, setModo] = useState<"optimizar" | "repartir">("optimizar")
  const [conductores, setConductores] = useState<{ id: string; nombre: string }[]>([])
  const [semana, setSemana] = useState<DiaSemana[]>([])
  const [lunes, setLunes] = useState(lunesDe(iso(new Date())))
  const [plan, setPlan] = useState<PlanAgente | null>(null)
  const [cargando, setCargando] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [aplicado, setAplicado] = useState("")
  const [descarga, setDescarga] = useState(60)
  const [margen, setMargen] = useState(20)

  useEffect(() => { listarConductoresAgente().then(setConductores) }, [])
  useEffect(() => { resumenSemanaAgente(lunes).then((r) => r.success && setSemana(r.dias || [])) }, [lunes])

  const planificar = useCallback(async () => {
    setCargando(true)
    setAplicado("")
    setPlan(null)
    const r = await planificarDiaAgente({ fecha, conductorId: conductor === "todos" ? undefined : conductor, salida, modo, descargaMin: descarga, margenMin: margen })
    setPlan(r)
    setSel(r.rutas?.[0]?.conductorId ?? null)
    setCargando(false)
  }, [fecha, conductor, salida, modo, descarga, margen])

  const aplicar = async () => {
    if (!plan?.cambios?.length) return
    setCargando(true)
    const r = await aplicarRepartoAgente(plan.cambios.map((c) => ({ servicioId: c.servicioId, aId: c.aId })))
    setCargando(false)
    setAplicado(r.success ? `Reparto aplicado: ${r.actualizados ?? 0} servicios asignados.` : r.error || "No se pudo aplicar")
    if (r.success) resumenSemanaAgente(lunes).then((x) => x.success && setSemana(x.dias || []))
  }

  const rutaSel: RutaAgente | undefined = plan?.rutas?.find((r) => r.conductorId === sel) || plan?.rutas?.[0]
  const marcadores = useMemo<Marcador[]>(() => {
    if (!plan?.rutas) return []
    const m: Marcador[] = []
    plan.rutas.forEach((r, i) => {
      if (rutaSel && r.conductorId !== rutaSel.conductorId) return
      r.paradas.forEach((p) => m.push({ id: `${r.conductorId}-${p.servicioId}`, lat: p.lat, lng: p.lon, color: COLORES[i % COLORES.length], etiqueta: `${p.orden}. ${p.cliente} · ${p.llegada}`, tipo: "parada" as const }))
    })
    return m
  }, [plan, rutaSel])
  const traza = useMemo(() => (rutaSel ? rutaSel.paradas.map((p) => ({ lat: p.lat, lng: p.lon })) : []), [rutaSel])

  const mover = (n: number) => setLunes(sumaDias(lunes, n * 7))

  return (
    <div className="space-y-5">
      {/* Semana */}
      <div className="print:hidden">
        <div className="flex items-center gap-2 mb-2">
          <Button size="sm" variant="outline" onClick={() => mover(-1)}><ChevronLeft className="w-4 h-4" /></Button>
          <span className="text-sm font-medium">Semana del {new Date(`${lunes}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}</span>
          <Button size="sm" variant="outline" onClick={() => mover(1)}><ChevronRight className="w-4 h-4" /></Button>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {semana.map((d) => (
            <button key={d.fecha} onClick={() => setFecha(d.fecha)} className={`rounded-lg border p-2 text-left text-xs ${CARGA[d.carga]} ${fecha === d.fecha ? "ring-2 ring-indigo-500" : ""}`}>
              <div className="font-semibold capitalize">{new Date(`${d.fecha}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })}</div>
              <div>{d.total} servicios</div>
              {d.sinConductor > 0 && <div className="text-amber-700">{d.sinConductor} sin conductor</div>}
              <div className="opacity-70">Tráfico {d.trafico}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Controles */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div><label className="text-xs text-gray-500">Día</label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
        <div>
          <label className="text-xs text-gray-500">Conductor</label>
          <select className="h-9 rounded-md border bg-white px-2 text-sm" value={conductor} onChange={(e) => setConductor(e.target.value)}>
            <option value="todos">Todos</option>
            {conductores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500">Salida</label>
          <select className="h-9 rounded-md border bg-white px-2 text-sm" value={salida === "auto" ? "auto" : "fija"} onChange={(e) => setSalida(e.target.value === "auto" ? "auto" : "08:00")}>
            <option value="auto">Automática (la mejor)</option>
            <option value="fija">Hora fija</option>
          </select>
        </div>
        {salida !== "auto" && <div><label className="text-xs text-gray-500">Hora</label><Input type="time" value={salida} onChange={(e) => setSalida(e.target.value)} /></div>}
        <div><label className="text-xs text-gray-500">Descarga por parada (min)</label><Input className="w-28" type="number" min={5} max={240} step={5} value={descarga} onChange={(e) => setDescarga(Number(e.target.value))} /></div>
        <div><label className="text-xs text-gray-500">Margen hora entrega (± min)</label><Input className="w-28" type="number" min={0} max={120} step={5} value={margen} onChange={(e) => setMargen(Number(e.target.value))} /></div>
        {conductores.length > 0 && (
          <div>
            <label className="text-xs text-gray-500">Qué hace el agente</label>
            <select className="h-9 rounded-md border bg-white px-2 text-sm" value={modo} onChange={(e) => setModo(e.target.value as "optimizar" | "repartir")}>
              <option value="optimizar">Optimizar las rutas actuales</option>
              <option value="repartir">Repartir entre conductores</option>
            </select>
          </div>
        )}
        <Button onClick={planificar} disabled={cargando}>{cargando ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Sparkles className="w-4 h-4 mr-1" />}Planificar con el agente</Button>
        {rutaSel && <Button variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4 mr-1" />Imprimir hoja de ruta</Button>}
      </div>

      {cargando && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Localizando direcciones y calculando la mejor ruta…</p>}
      {plan && !plan.success && <p className="text-sm text-red-600">{plan.error}</p>}

      {plan?.success && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-full bg-indigo-50 text-indigo-800 px-3 py-1 text-xs">{plan.fuenteTrafico ? FUENTE[plan.fuenteTrafico] : ""}</span>
            {plan.totales && plan.totales.servicios > 0 && <span><b>{plan.totales.servicios}</b> servicios · <b>{plan.totales.km} km</b> · <b>{dur(plan.totales.minutos)}</b> en total</span>}
          </div>

          {(plan.avisos?.length || 0) > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm space-y-1">
              {plan.avisos!.map((a, i) => <p key={i} className="flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />{a}</p>)}
            </div>
          )}
          {(plan.consejos?.length || 0) > 0 && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm space-y-1">
              <p className="font-medium flex items-center gap-2"><Sparkles className="w-4 h-4" />Consejos del agente</p>
              {plan.consejos!.map((a, i) => <p key={i}>• {a}</p>)}
            </div>
          )}

          {(plan.cambios?.length || 0) > 0 && (
            <div className="rounded-lg border p-3 bg-white space-y-2 print:hidden">
              <p className="font-medium text-sm">Reparto propuesto: {plan.cambios!.length} servicios cambian de conductor</p>
              <ul className="text-sm text-gray-700 max-h-40 overflow-y-auto space-y-0.5">
                {plan.cambios!.map((c) => <li key={c.servicioId}>{c.cliente}: {c.de} → <b>{c.a}</b></li>)}
              </ul>
              <Button size="sm" onClick={aplicar} disabled={cargando || !!aplicado}><Check className="w-4 h-4 mr-1" />Aplicar reparto</Button>
              {aplicado && <p className="text-sm text-green-700">{aplicado}</p>}
            </div>
          )}

          {(plan.sinConductor?.length || 0) > 0 && (
            <div className="rounded-lg border p-3 bg-white text-sm print:hidden">
              <p className="font-medium mb-1">Sin conductor ({plan.sinConductor!.length})</p>
              <ul className="text-gray-700 space-y-0.5">{plan.sinConductor!.map((s) => <li key={s.servicioId}>{s.tipo === "entrega" ? "Entrega" : "Recogida"} · {s.cliente} · {s.direccion}{s.ventana ? ` · ${s.ventana}` : ""}</li>)}</ul>
              {conductores.length > 0 && <p className="text-xs text-gray-500 mt-1">Cambia «Qué hace el agente» a «Repartir entre conductores» para asignarlos.</p>}
            </div>
          )}

          {(plan.rutas?.length || 0) > 1 && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {plan.rutas!.map((r, i) => (
                <Button key={r.conductorId} size="sm" variant={rutaSel?.conductorId === r.conductorId ? "default" : "outline"} onClick={() => setSel(r.conductorId)}>
                  <span className="w-2.5 h-2.5 rounded-full mr-2" style={{ background: COLORES[i % COLORES.length] }} />{r.conductor} · {r.paradas.length}
                </Button>
              ))}
            </div>
          )}

          {rutaSel && (
            <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-white p-3">
                  <h2 className="font-semibold">{rutaSel.conductor}</h2>
                  <span className={`text-xs px-2 py-0.5 rounded ${RIESGO[rutaSel.riesgo]}`}>Riesgo {rutaSel.riesgo}</span>
                  <span className="text-sm">Sale <b>{rutaSel.salida}</b> · vuelve <b>{rutaSel.regreso}</b> · <b>{rutaSel.kmTotal} km</b> · {dur(rutaSel.minutosTotal)}</span>
                  {rutaSel.ahorroMin > 0 && <span className="text-xs text-green-700">Ahorra ~{rutaSel.ahorroMin} min frente al orden por horario</span>}
                  {rutaSel.salidaSugerida && <span className="text-xs text-indigo-700">Sugerencia: salir a las {rutaSel.salidaSugerida}</span>}
                  <a className="ml-auto print:hidden" href={rutaSel.mapsUrl} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><Navigation className="w-4 h-4 mr-1" />Google Maps</Button></a>
                </div>
                {rutaSel.paradas.map((p) => (
                  <div key={p.servicioId} className="border border-gray-200 rounded-lg bg-white p-3 flex flex-wrap items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-sm flex items-center justify-center">{p.orden}</span>
                    <div className="text-center w-14"><div className="font-semibold">{p.llegada}</div><div className="text-[10px] text-gray-500">llegada</div></div>
                    <div className="text-center w-24"><div className="text-xs font-medium">{p.inicioDescarga}–{p.finDescarga}</div><div className="text-[10px] text-gray-500">descarga {p.descargaMin} min</div></div>
                    <span className={`text-xs px-2 py-0.5 rounded ${p.tipo === "entrega" ? "bg-blue-100 text-blue-900" : "bg-purple-100 text-purple-900"}`}>{p.tipo === "entrega" ? "Entrega" : "Recogida"}</span>
                    <div className="flex-1 min-w-[200px]">
                      <p className="font-medium">{p.cliente} <span className="text-gray-500 font-normal">· {p.numeroPedido}{p.evento ? ` · ${p.evento}` : ""}</span></p>
                      <p className="text-sm text-gray-600">{p.direccion}</p>
                      <p className="text-xs text-gray-500">+{p.tramoKm} km · {p.tramoMin} min de viaje{p.ventana ? ` · hora de entrega ${p.ventana}` : ""}</p>
                    </div>
                    {p.esperaMin > 0 && <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded">espera {p.esperaMin} min</span>}
                    {p.tardeMin > 0 && <span className="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded">{p.tardeMin} min tarde</span>}
                    <a className="text-sm text-indigo-600 underline print:hidden" href={`https://waze.com/ul?ll=${p.lat},${p.lon}&navigate=yes`} target="_blank" rel="noreferrer">Waze</a>
                    {p.telefono && <a className="text-sm text-indigo-600 underline print:no-underline" href={`tel:${p.telefono}`}>{p.telefono}</a>}
                  </div>
                ))}
              </div>
              <div className="print:hidden"><Mapa marcadores={marcadores} trazado={traza} altura="460px" /></div>
            </div>
          )}

          {(plan.sinLocalizar?.length || 0) > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
              <p className="font-medium">No se pudieron localizar ({plan.sinLocalizar!.length})</p>
              <ul className="space-y-0.5">{plan.sinLocalizar!.map((s) => <li key={s.servicioId}>{s.cliente}: {s.direccion || "sin dirección"} ({s.motivo})</li>)}</ul>
            </div>
          )}
          {plan.rutas?.length === 0 && !(plan.sinLocalizar?.length) && <p className="text-sm text-gray-500">{plan.consejos?.[0] || "No hay servicios ese día."}</p>}
        </>
      )}
    </div>
  )
}

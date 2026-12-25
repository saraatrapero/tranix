"use client"

import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2 } from "lucide-react"
import { getUnidadesMantenimiento, getMantenimientos, crearMantenimiento, finalizarMantenimiento } from "@/app/actions/mantenimiento-actions"
import { pedirTexto } from "@/lib/confirmar"

const eur = (n: number) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fecha = (f?: string) => (f ? new Date(f).toLocaleDateString("es-ES") : "—")
const TIPOS: Record<string, string> = { revision: "Revisión", reparacion: "Reparación", limpieza: "Limpieza" }
const campo = "w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white"

export function MantenimientoPanel() {
  const [unidades, setUnidades] = useState<any[]>([])
  const [lista, setLista] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [busca, setBusca] = useState("")
  const [entidad, setEntidad] = useState("")
  const [tipo, setTipo] = useState("revision")
  const [fin, setFin] = useState("")
  const [coste, setCoste] = useState("")
  const [notas, setNotas] = useState("")
  const [verFinalizados, setVerFinalizados] = useState(false)

  const cargar = async () => {
    const [u, m] = await Promise.all([getUnidadesMantenimiento(), getMantenimientos()])
    setUnidades(u.data || [])
    setLista(m.data || [])
    setError(!m.success ? m.error || "" : "")
    setCargando(false)
  }
  useEffect(() => {
    cargar()
  }, [])

  const candidatas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return unidades.filter((u) => u.estado !== "mantenimiento" && (!q || u.articulo.toLowerCase().includes(q) || String(u.codigo).toLowerCase().includes(q))).slice(0, 100)
  }, [unidades, busca])

  const enviar = async () => {
    if (!entidad) return setAviso("Elige la unidad")
    const r = await crearMantenimiento({ entidad_id: entidad, tipo, fecha_fin_prevista: fin || undefined, coste: Number(coste) || 0, notas })
    setAviso(r.success ? "Unidad enviada a mantenimiento: ya no aparece disponible" : r.error || "Error")
    if (r.success) {
      setEntidad("")
      setFin("")
      setCoste("")
      setNotas("")
      cargar()
    }
  }

  const finalizar = async (m: any) => {
    const v = await pedirTexto("Coste final (€):", String(m.coste || 0))
    if (v === null) return
    const r = await finalizarMantenimiento(m.id, Number(v.replace(",", ".")) || 0)
    setAviso(r.success ? "Mantenimiento finalizado: la unidad vuelve a estar disponible" : r.error || "Error")
    if (r.success) cargar()
  }

  if (cargando) return <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando...</p>

  const enCurso = lista.filter((m) => m.estado === "en_curso")
  const finalizados = lista.filter((m) => m.estado === "finalizado")
  const costePorArticulo = new Map<string, number>()
  for (const m of lista) costePorArticulo.set(m.articulo_nombre || "?", (costePorArticulo.get(m.articulo_nombre || "?") || 0) + Number(m.coste || 0))
  const top = [...costePorArticulo.entries()].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 5)

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600">{error}</p>}
      {aviso && <p className="text-sm bg-indigo-50 border border-indigo-200 rounded p-2 text-indigo-900">{aviso}</p>}

      <div className="border border-gray-200 rounded-lg bg-white p-4 space-y-3">
        <h3 className="font-semibold">Enviar una unidad a mantenimiento</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input placeholder="Buscar artículo o código…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select className={campo} value={entidad} onChange={(e) => setEntidad(e.target.value)}>
            <option value="">Unidad ({candidatas.length})</option>
            {candidatas.map((u) => <option key={u.id} value={u.id}>{u.articulo} · {u.codigo}</option>)}
          </select>
          <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <div><label className="text-xs text-gray-500">Vuelve el día (previsto)</label><Input type="date" value={fin} onChange={(e) => setFin(e.target.value)} /></div>
          <div><label className="text-xs text-gray-500">Coste estimado (€)</label><Input type="number" step="0.01" value={coste} onChange={(e) => setCoste(e.target.value)} /></div>
          <div><label className="text-xs text-gray-500">Notas</label><Input value={notas} onChange={(e) => setNotas(e.target.value)} /></div>
        </div>
        <Button onClick={enviar}>Enviar a mantenimiento</Button>
      </div>

      <h3 className="font-semibold">En curso ({enCurso.length})</h3>
      {enCurso.length === 0 && <p className="text-sm text-gray-500">Ninguna unidad en mantenimiento.</p>}
      {enCurso.map((m) => {
        const tarde = m.fecha_fin_prevista && m.fecha_fin_prevista < new Date().toISOString().slice(0, 10)
        return (
          <div key={m.id} className="border border-gray-200 rounded-lg bg-white p-3 flex flex-wrap items-center gap-3">
            <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900">{TIPOS[m.tipo] || m.tipo}</span>
            <strong>{m.articulo_nombre}</strong>
            <span className="text-sm text-gray-500">{m.codigo}</span>
            <span className="text-xs text-gray-500">desde {fecha(m.fecha_inicio)}</span>
            {m.fecha_fin_prevista && <span className={`text-xs ${tarde ? "text-red-700 font-medium" : "text-gray-500"}`}>previsto {fecha(m.fecha_fin_prevista)}{tarde ? " (retrasado)" : ""}</span>}
            {m.notas && <span className="text-sm text-gray-600">{m.notas}</span>}
            <span className="ml-auto font-medium">{eur(m.coste)}</span>
            <Button size="sm" variant="outline" onClick={() => finalizar(m)}>Finalizar</Button>
          </div>
        )
      })}

      {top.length > 0 && (
        <div className="border border-gray-200 rounded-lg bg-white p-4">
          <h3 className="font-semibold mb-2">Artículos que más cuestan en mantenimiento</h3>
          {top.map(([n, c]) => <div key={n} className="flex justify-between text-sm py-1"><span>{n}</span><strong>{eur(c)}</strong></div>)}
        </div>
      )}

      <label className="flex items-center gap-2 text-sm w-fit"><input type="checkbox" checked={verFinalizados} onChange={(e) => setVerFinalizados(e.target.checked)} /> Ver historial ({finalizados.length})</label>
      {verFinalizados && finalizados.map((m) => (
        <div key={m.id} className="border border-gray-100 rounded bg-gray-50 p-2 text-sm flex flex-wrap gap-3">
          <span>{TIPOS[m.tipo] || m.tipo}</span><strong>{m.articulo_nombre}</strong><span className="text-gray-500">{m.codigo}</span>
          <span className="text-gray-500">{fecha(m.fecha_inicio)} → {fecha(m.fecha_fin_real)}</span><span className="ml-auto">{eur(m.coste)}</span>
        </div>
      ))}
    </div>
  )
}

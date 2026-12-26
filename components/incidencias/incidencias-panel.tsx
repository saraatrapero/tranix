"use client"

import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2 } from "lucide-react"
import {
  getPedidosParaSelector,
  getIncidencias,
  crearIncidencia,
  actualizarIncidencia,
  getFianzas,
  crearFianza,
  resolverFianza,
} from "@/app/actions/incidencias-actions"
import { confirmar, pedirTexto } from "@/lib/confirmar"

const eur = (n: number) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fecha = (f?: string) => (f ? new Date(f).toLocaleDateString("es-ES") : "—")
const TIPOS: Record<string, string> = { roto: "Roto", perdido: "Perdido", sucio: "Sucio", faltante: "Faltante", otro: "Otro" }
const campo = "w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white"

export function IncidenciasPanel() {
  const [tab, setTab] = useState<"incidencias" | "fianzas">("incidencias")
  const [pedidos, setPedidos] = useState<any[]>([])
  const [incidencias, setIncidencias] = useState<any[]>([])
  const [fianzas, setFianzas] = useState<any[]>([])
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [pedidoId, setPedidoId] = useState("")
  const [articuloId, setArticuloId] = useState("")
  const [fianzaImporte, setFianzaImporte] = useState("")
  const [fianzaPedido, setFianzaPedido] = useState("")
  const [filtro, setFiltro] = useState("abierta")

  const cargar = async () => {
    const [p, i, f] = await Promise.all([getPedidosParaSelector(), getIncidencias(), getFianzas()])
    setPedidos(p.data || [])
    setIncidencias(i.data || [])
    setFianzas(f.data || [])
    setError(!i.success ? i.error || "" : !f.success ? f.error || "" : "")
    setCargando(false)
  }
  useEffect(() => {
    cargar()
  }, [])

  const pedido = useMemo(() => pedidos.find((p) => p.id === pedidoId), [pedidos, pedidoId])

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    if (pedido) {
      fd.set("pedido_id", pedido.id)
      fd.set("numero_pedido", pedido.numero_pedido || "")
      fd.set("cliente_id", pedido.cliente_id || "")
      fd.set("cliente_nombre", pedido.cliente_nombre || "")
    }
    const art = pedido?.articulos.find((a: any) => a.id === articuloId)
    if (art) {
      fd.set("articulo_id", art.id)
      if (!String(fd.get("articulo_nombre") || "").trim()) fd.set("articulo_nombre", art.nombre)
    }
    fd.set("cargo_cliente", fd.get("cargo_cliente") ? "1" : "0")
    setGuardando(true)
    const r = await crearIncidencia(fd)
    setGuardando(false)
    if (!r.success) return setAviso(r.error || "No se pudo guardar")
    setAviso("Incidencia registrada")
    ;(e.target as HTMLFormElement).reset()
    setPedidoId("")
    setArticuloId("")
    cargar()
  }

  const cambiar = async (id: string, estado: string) => {
    const r = await actualizarIncidencia(id, { estado })
    if (r.success) cargar()
    else setAviso(r.error || "Error")
  }

  const nuevaFianza = async () => {
    const p = pedidos.find((x) => x.id === fianzaPedido)
    if (!p) return setAviso("Elige el pedido de la fianza")
    const r = await crearFianza({ pedido_id: p.id, numero_pedido: p.numero_pedido, cliente_id: p.cliente_id, cliente_nombre: p.cliente_nombre, importe: Number(fianzaImporte) })
    setAviso(r.success ? "Fianza registrada" : r.error || "Error")
    if (r.success) {
      setFianzaImporte("")
      setFianzaPedido("")
      cargar()
    }
  }

  const resolver = async (f: any, estado: "devuelta" | "aplicada") => {
    // Sugerencia: daños cargables abiertos del mismo pedido
    const danos = incidencias.filter((i) => i.pedido_id === f.pedido_id && i.cargo_cliente && i.estado !== "resuelta").reduce((s, i) => s + Number(i.coste || 0), 0)
    let importe = 0
    if (estado === "aplicada") {
      const v = await pedirTexto(`Importe de la fianza que se aplica a daños (fianza ${eur(f.importe)}${danos ? `, daños cargables de este pedido: ${eur(danos)}` : ""}):`, String(Math.min(danos || f.importe, f.importe)))
      if (v === null) return
      importe = Number(v.replace(",", "."))
      if (!(importe > 0)) return
    } else if (!await confirmar("¿Devolver la fianza completa al cliente?")) return
    const r = await resolverFianza(f.id, estado, importe)
    setAviso(r.success ? "Fianza actualizada" : r.error || "Error")
    if (r.success) cargar()
  }

  if (cargando) return <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando...</p>

  const lista = incidencias.filter((i) => filtro === "todas" || i.estado === filtro)
  const cargable = incidencias.filter((i) => i.cargo_cliente && i.estado === "abierta").reduce((s, i) => s + Number(i.coste || 0), 0)
  const retenido = fianzas.filter((f) => f.estado === "retenida").reduce((s, f) => s + Number(f.importe || 0), 0)

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600">{error}</p>}
      {aviso && <p className="text-sm bg-indigo-50 border border-indigo-200 rounded p-2 text-indigo-900">{aviso}</p>}
      <div className="flex gap-2">
        {(["incidencias", "fianzas"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`px-4 py-2 text-sm rounded-md border ${tab === t ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-gray-300"}`}>
            {t === "incidencias" ? `Incidencias (${incidencias.filter((i) => i.estado === "abierta").length} abiertas)` : `Fianzas (${eur(retenido)} retenidas)`}
          </button>
        ))}
      </div>

      {tab === "incidencias" && (
        <>
          <form onSubmit={enviar} className="border border-gray-200 rounded-lg bg-white p-4 space-y-3">
            <h3 className="font-semibold">Registrar incidencia</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select className={campo} value={pedidoId} onChange={(e) => { setPedidoId(e.target.value); setArticuloId("") }}>
                <option value="">Pedido (opcional)</option>
                {pedidos.map((p) => <option key={p.id} value={p.id}>{p.numero_pedido} · {p.cliente_nombre}</option>)}
              </select>
              <select className={campo} value={articuloId} onChange={(e) => setArticuloId(e.target.value)} disabled={!pedido}>
                <option value="">Artículo del pedido</option>
                {pedido?.articulos.map((a: any) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
              <Input name="articulo_nombre" placeholder="…o escribe el artículo" />
              <select name="tipo" className={campo} defaultValue="roto">
                {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <Input name="coste" type="number" step="0.01" placeholder="Coste del daño (€)" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="cargo_cliente" /> Cargar al cliente</label>
            </div>
            <textarea name="descripcion" className={campo} rows={2} placeholder="Descripción del daño o la incidencia" />
            <div className="flex flex-wrap items-center gap-3">
              <input type="file" name="fotos" accept="image/*" multiple capture="environment" className="text-sm" />
              <Button type="submit" disabled={guardando}>{guardando ? "Guardando..." : "Registrar"}</Button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <select className={campo + " max-w-[180px]"} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="abierta">Abiertas</option><option value="cargada">Cargadas</option><option value="resuelta">Resueltas</option><option value="todas">Todas</option>
            </select>
            <span className="text-gray-600">Pendiente de cargar a clientes: <strong>{eur(cargable)}</strong></span>
          </div>

          {lista.length === 0 && <p className="text-sm text-gray-500">No hay incidencias en esta vista.</p>}
          {lista.map((i) => (
            <div key={i.id} className="border border-gray-200 rounded-lg bg-white p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-800">{TIPOS[i.tipo] || i.tipo}</span>
                <strong>{i.articulo_nombre || "Sin artículo"}</strong>
                <span className="text-sm text-gray-500">{i.numero_pedido ? `${i.numero_pedido} · ` : ""}{i.cliente_nombre}</span>
                <span className="text-xs text-gray-500 ml-auto">{fecha(i.created_at)}</span>
                <span className="font-medium">{eur(i.coste)}{i.cargo_cliente ? " (a cargo del cliente)" : ""}</span>
              </div>
              {i.descripcion && <p className="text-sm text-gray-700">{i.descripcion}</p>}
              {Array.isArray(i.fotos) && i.fotos.length > 0 && (
                <div className="flex flex-wrap gap-2">{i.fotos.map((u: string) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Foto de la incidencia" className="h-20 w-20 object-cover rounded border" /></a>)}</div>
              )}
              <div className="flex gap-2">
                {i.estado === "abierta" && i.cargo_cliente && <Button size="sm" variant="outline" onClick={() => cambiar(i.id, "cargada")}>Marcar como cargada</Button>}
                {i.estado !== "resuelta" && <Button size="sm" variant="outline" onClick={() => cambiar(i.id, "resuelta")}>Resolver</Button>}
                {i.estado === "resuelta" && <Button size="sm" variant="ghost" onClick={() => cambiar(i.id, "abierta")}>Reabrir</Button>}
              </div>
            </div>
          ))}
        </>
      )}

      {tab === "fianzas" && (
        <>
          <div className="border border-gray-200 rounded-lg bg-white p-4 flex flex-wrap items-end gap-3">
            <select className={campo + " max-w-xs"} value={fianzaPedido} onChange={(e) => setFianzaPedido(e.target.value)}>
              <option value="">Pedido</option>
              {pedidos.map((p) => <option key={p.id} value={p.id}>{p.numero_pedido} · {p.cliente_nombre}</option>)}
            </select>
            <Input className="max-w-[160px]" type="number" step="0.01" placeholder="Importe (€)" value={fianzaImporte} onChange={(e) => setFianzaImporte(e.target.value)} />
            <Button onClick={nuevaFianza}>Registrar fianza</Button>
          </div>
          {fianzas.length === 0 && <p className="text-sm text-gray-500">No hay fianzas registradas.</p>}
          {fianzas.map((f) => (
            <div key={f.id} className="border border-gray-200 rounded-lg bg-white p-3 flex flex-wrap items-center gap-3">
              <strong>{f.numero_pedido}</strong>
              <span className="text-sm text-gray-500">{f.cliente_nombre}</span>
              <span className="font-medium">{eur(f.importe)}</span>
              <span className={`text-xs px-2 py-0.5 rounded ${f.estado === "retenida" ? "bg-amber-100 text-amber-900" : f.estado === "devuelta" ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900"}`}>
                {f.estado}{f.estado === "aplicada" ? ` (${eur(f.importe_aplicado)})` : ""}
              </span>
              <span className="text-xs text-gray-500">{fecha(f.created_at)}</span>
              {f.estado === "retenida" && (
                <div className="ml-auto flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => resolver(f, "devuelta")}>Devolver</Button>
                  <Button size="sm" variant="outline" onClick={() => resolver(f, "aplicada")}>Aplicar a daños</Button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

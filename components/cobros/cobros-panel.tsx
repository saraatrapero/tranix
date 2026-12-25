"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react"
import { getCobros, enviarRecordatorioCliente, registrarRecordatorioWhatsApp, marcarFacturaPagada } from "@/app/actions/cobros-actions"
import { confirmar } from "@/lib/confirmar"

const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fecha = (f?: string) => (f ? new Date(f).toLocaleDateString("es-ES") : "—")
const TRAMOS: [string, string][] = [
  ["0-30", "1-30 días"],
  ["31-60", "31-60 días"],
  ["61-90", "61-90 días"],
  ["mas-90", "+90 días"],
]

export function CobrosPanel() {
  const [datos, setDatos] = useState<any>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [soloVencidas, setSoloVencidas] = useState(true)
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [trabajando, setTrabajando] = useState<string | null>(null)

  const cargar = async () => {
    setCargando(true)
    const r = await getCobros()
    setCargando(false)
    if (!r.success) return setError(r.error || "No se pudo cargar")
    setError("")
    setDatos(r)
  }
  useEffect(() => {
    cargar()
  }, [])

  const alternar = (id: string) => {
    const n = new Set(abiertos)
    n.has(id) ? n.delete(id) : n.add(id)
    setAbiertos(n)
  }

  const email = async (c: any) => {
    setTrabajando(c.cliente_id)
    const r = await enviarRecordatorioCliente(c.cliente_id)
    setTrabajando(null)
    setAviso(r.success ? `Recordatorio enviado a ${c.cliente?.nombre}` : r.error || "No se pudo enviar")
    if (r.success) cargar()
  }

  const whatsapp = async (c: any) => {
    const tel = String(c.cliente?.telefono || "").replace(/\D/g, "")
    if (!tel) return setAviso("El cliente no tiene teléfono")
    const vencidas = c.facturas.filter((f: any) => f.diasVencida > 0)
    const lista = vencidas.map((f: any) => `${f.numero_factura} (${eur(f.importe)})`).join(", ")
    const msg = `Hola ${c.cliente?.nombre}, te escribimos de ${datos.empresa}. Tienes pendientes de pago las facturas ${lista}, un total de ${eur(c.vencido)}. ¿Puedes revisarlo? Gracias.`
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`, "_blank")
    await registrarRecordatorioWhatsApp(c.cliente_id, c.vencido, vencidas.length)
    cargar()
  }

  const pagada = async (id: string) => {
    if (!await confirmar("¿Marcar esta factura como pagada?")) return
    const r = await marcarFacturaPagada(id)
    setAviso(r.success ? "Factura marcada como pagada" : r.error || "Error")
    if (r.success) cargar()
  }

  if (cargando && !datos) return <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando...</p>
  if (error) return <p className="text-sm text-red-600">{error}</p>
  const r = datos.resumen
  const clientes = r.clientes.filter((c: any) => (soloVencidas ? c.vencido > 0 : true))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="border border-gray-200 rounded-lg bg-white p-4"><p className="text-xs text-gray-500">Pendiente total</p><p className="text-xl font-bold">{eur(r.totalPendiente)}</p></div>
        <div className="border border-red-200 rounded-lg bg-red-50 p-4"><p className="text-xs text-red-700">Vencido</p><p className="text-xl font-bold text-red-800">{eur(r.totalVencido)}</p></div>
        <div className="border border-gray-200 rounded-lg bg-white p-4"><p className="text-xs text-gray-500">Facturas vencidas</p><p className="text-xl font-bold">{r.numFacturasVencidas}</p></div>
        <div className="border border-gray-200 rounded-lg bg-white p-4"><p className="text-xs text-gray-500">Clientes con deuda</p><p className="text-xl font-bold">{r.clientes.filter((c: any) => c.vencido > 0).length}</p></div>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        {TRAMOS.map(([k, l]) => (
          <span key={k} className="px-2 py-1 rounded bg-gray-100">{l}: <strong>{eur(r.porTramo[k] || 0)}</strong></span>
        ))}
      </div>

      <label className="flex items-center gap-2 text-sm w-fit"><input type="checkbox" checked={soloVencidas} onChange={(e) => setSoloVencidas(e.target.checked)} /> Solo clientes con facturas vencidas</label>
      {aviso && <p className="text-sm bg-indigo-50 border border-indigo-200 rounded p-2 text-indigo-900">{aviso}</p>}
      {clientes.length === 0 && <p className="text-sm text-gray-500">No hay deuda pendiente. 🎉</p>}

      {clientes.map((c: any) => {
        const abierto = abiertos.has(c.cliente_id || "x")
        const ult = c.cliente_id ? datos.ultimosRecordatorios?.[c.cliente_id] : null
        return (
          <div key={c.cliente_id || "x"} className="border border-gray-200 rounded-lg bg-white">
            <div className="flex flex-wrap items-center gap-3 p-3">
              <button type="button" className="flex items-center gap-2 flex-1 min-w-[180px] text-left" onClick={() => alternar(c.cliente_id || "x")}>
                {abierto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <span><strong>{c.cliente?.nombre || "Sin cliente"}</strong><span className="block text-xs text-gray-500">{c.facturas.length} facturas · hasta {c.maxDiasVencida} días de retraso</span></span>
              </button>
              <span className="text-sm">Vencido <strong className="text-red-700">{eur(c.vencido)}</strong></span>
              <span className="text-sm text-gray-500">Total {eur(c.total)}</span>
              {ult && <span className="text-xs text-gray-500">Último aviso: {fecha(ult.fecha)} ({ult.canal})</span>}
              {c.cliente_id && c.vencido > 0 && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={trabajando === c.cliente_id} onClick={() => email(c)}>{trabajando === c.cliente_id ? "Enviando..." : "Email"}</Button>
                  <Button size="sm" variant="outline" onClick={() => whatsapp(c)}>WhatsApp</Button>
                </div>
              )}
            </div>
            {abierto && (
              <div className="border-t border-gray-200 divide-y divide-gray-100 text-sm">
                {c.facturas.map((f: any) => (
                  <div key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
                    <span className="font-medium w-36">{f.numero_factura}</span>
                    <span className="text-gray-500">Vence {fecha(f.fecha_vencimiento)}</span>
                    <span className={f.diasVencida > 0 ? "text-red-700" : "text-gray-500"}>{f.diasVencida > 0 ? `${f.diasVencida} días vencida` : "En plazo"}</span>
                    <span className="ml-auto font-medium">{eur(f.importe)}</span>
                    <Button size="sm" variant="ghost" onClick={() => pagada(f.id)}>Marcar pagada</Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

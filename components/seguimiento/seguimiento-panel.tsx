"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { getSeguimiento, redactarSeguimiento, registrarSeguimiento } from "@/app/actions/seguimiento-actions"

const eur = (n: number) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fecha = (f?: string) => (f ? new Date(f).toLocaleDateString("es-ES") : "—")

export function SeguimientoPanel() {
  const [lista, setLista] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [editando, setEditando] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState("")
  const [redactando, setRedactando] = useState(false)

  const cargar = async () => {
    const r: any = await getSeguimiento()
    setCargando(false)
    if (!r.success) return setError(r.error || "Error")
    setLista(r.data)
    if (r.aviso) setAviso(r.aviso)
  }
  useEffect(() => {
    cargar()
  }, [])

  const redactar = async (id: string) => {
    setEditando(id)
    setMensaje("")
    setRedactando(true)
    const r = await redactarSeguimiento(id)
    setRedactando(false)
    if (r.success) setMensaje(r.mensaje || "")
    else setAviso(r.error || "No se pudo redactar")
  }

  const enviar = async (r: any, canal: "whatsapp" | "email") => {
    if (!mensaje.trim()) return
    if (canal === "whatsapp") {
      const tel = String(r.cliente_telefono || "").replace(/\D/g, "")
      if (!tel) return setAviso("El cliente no tiene teléfono")
      window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`, "_blank")
    } else {
      if (!r.cliente_email) return setAviso("El cliente no tiene email")
      window.location.href = `mailto:${r.cliente_email}?subject=${encodeURIComponent("Sobre tu presupuesto " + r.numero_reserva)}&body=${encodeURIComponent(mensaje)}`
    }
    await registrarSeguimiento(r.id, canal, mensaje)
    setEditando(null)
    cargar()
  }

  if (cargando) return <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando...</p>

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      {aviso && <p className="text-sm bg-indigo-50 border border-indigo-200 rounded p-2 text-indigo-900">{aviso}</p>}
      {lista.length === 0 && !error && <p className="text-sm text-gray-500">No hay presupuestos pendientes de confirmar.</p>}
      {lista.map((r) => {
        const urgente = r.diasSinRespuesta >= 7
        return (
          <div key={r.id} className="border border-gray-200 rounded-lg bg-white p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`text-xs px-2 py-0.5 rounded ${urgente ? "bg-red-100 text-red-800" : r.diasSinRespuesta >= 3 ? "bg-amber-100 text-amber-900" : "bg-gray-100 text-gray-700"}`}>
                {r.diasSinRespuesta} días sin respuesta
              </span>
              <Link href={`/reservas/${r.id}`} className="font-semibold hover:underline">{r.numero_reserva}</Link>
              <span>{r.cliente_nombre}{r.cliente_empresa ? ` · ${r.cliente_empresa}` : ""}</span>
              {r.nombre_evento && <span className="text-sm text-gray-500">{r.nombre_evento}</span>}
              <span className="text-xs text-gray-500">{fecha(r.fecha_inicio)} → {fecha(r.fecha_fin)}</span>
              <span className="ml-auto font-medium">{eur(r.total)}</span>
              {r.ultimoSeguimiento && <span className="text-xs text-gray-500">Último seguimiento: {fecha(r.ultimoSeguimiento.fecha)} ({r.ultimoSeguimiento.canal})</span>}
              <Button size="sm" variant="outline" onClick={() => redactar(r.id)}>Redactar seguimiento</Button>
            </div>
            {editando === r.id && (
              <div className="space-y-2 border-t border-gray-100 pt-2">
                {redactando ? (
                  <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Redactando...</p>
                ) : (
                  <>
                    <textarea className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white" rows={4} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => enviar(r, "whatsapp")}>Enviar por WhatsApp</Button>
                      <Button size="sm" variant="outline" onClick={() => enviar(r, "email")}>Enviar por email</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditando(null)}>Cerrar</Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

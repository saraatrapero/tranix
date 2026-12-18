"use client"

import dynamic from "next/dynamic"
import { useEffect, useMemo, useState } from "react"
import type { Marcador } from "./mapa-leaflet"

const Mapa = dynamic(() => import("./mapa-leaflet").then((m) => m.MapaLeaflet), { ssr: false })

interface Datos {
  estado: "pendiente" | "en_ruta" | "llegado" | "entregado"
  numero?: string
  evento?: string
  eta?: string | null
  distancia_km?: number | null
  llegada?: string | null
  camion?: { lat: number; lng: number } | null
  destino?: { lat: number; lng: number } | null
}

const hhmm = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "")

export function SeguimientoCliente({ id, token }: { id: string; token: string }) {
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let vivo = true
    const cargar = async () => {
      try {
        const r = await fetch(`/api/seguimiento-envio/${id}?t=${encodeURIComponent(token)}`, { cache: "no-store" })
        const j = await r.json()
        if (!vivo) return
        if (!r.ok) setError(j.error || "No se pudo cargar")
        else { setD(j); setError("") }
      } catch {
        if (vivo) setError("Sin conexión")
      }
    }
    cargar()
    const t = setInterval(cargar, 30000)
    return () => { vivo = false; clearInterval(t) }
  }, [id, token])

  const marcadores = useMemo<Marcador[]>(() => {
    const m: Marcador[] = []
    if (d?.camion) m.push({ id: "c", lat: d.camion.lat, lng: d.camion.lng, color: "#16a34a", etiqueta: "Tu pedido" })
    if (d?.destino) m.push({ id: "d", lat: d.destino.lat, lng: d.destino.lng, color: "#2563eb", etiqueta: "Destino", tipo: "destino" })
    return m
  }, [d])

  const titulo = !d ? "" : d.estado === "entregado" ? "Entregado ✅" : d.estado === "llegado" ? "Tu pedido ha llegado" : d.estado === "en_ruta" ? "Tu pedido está en camino" : "Tu pedido aún no ha salido"
  return (
    <main className="min-h-screen bg-muted/30 flex justify-center p-4">
      <div className="w-full max-w-xl space-y-4">
        <h1 className="text-xl font-bold pt-4">Seguimiento de tu pedido</h1>
        {error && <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        {!d && !error && <p className="text-sm text-muted-foreground">Cargando…</p>}
        {d && (
          <div className="rounded-xl border bg-background p-5 space-y-2">
            <div className="text-xs text-muted-foreground">{[d.numero, d.evento].filter(Boolean).join(" · ")}</div>
            <div className="text-2xl font-semibold">{titulo}</div>
            {d.estado === "en_ruta" && d.eta && <p>Llegada estimada sobre las <b>{hhmm(d.eta)}</b>{d.distancia_km != null && ` · a ${d.distancia_km} km`}</p>}
            {d.estado === "llegado" && d.llegada && <p>Llegó a las {hhmm(d.llegada)}.</p>}
            {d.estado === "pendiente" && <p className="text-sm text-muted-foreground">En cuanto el camión salga verás aquí su recorrido.</p>}
          </div>
        )}
        {d?.estado === "en_ruta" && marcadores.length > 0 && <Mapa marcadores={marcadores} altura="340px" />}
        <p className="text-xs text-muted-foreground text-center">La posición es aproximada y se actualiza cada 30 segundos.</p>
      </div>
    </main>
  )
}

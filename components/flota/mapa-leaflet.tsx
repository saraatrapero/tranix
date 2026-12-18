"use client"

import { useEffect, useRef } from "react"
import "leaflet/dist/leaflet.css"
import type * as LType from "leaflet"

export interface Marcador {
  id: string
  lat: number
  lng: number
  color: string
  etiqueta: string
  popup?: string
  rumbo?: number | null
  tipo?: "camion" | "destino" | "parada"
}

interface Props {
  marcadores: Marcador[]
  trazado?: { lat: number; lng: number }[]
  seleccionado?: string | null
  onSeleccion?: (id: string) => void
  ajustar?: boolean
  altura?: string
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

export function MapaLeaflet({ marcadores, trazado, seleccionado, onSeleccion, ajustar = true, altura = "520px" }: Props) {
  const div = useRef<HTMLDivElement>(null)
  const L = useRef<typeof LType | null>(null)
  const mapa = useRef<LType.Map | null>(null)
  const capa = useRef<LType.LayerGroup | null>(null)
  const ajustado = useRef(false)
  const cb = useRef(onSeleccion)
  cb.current = onSeleccion

  // Crear el mapa una sola vez
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const leaflet = (await import("leaflet")).default
      if (!vivo || !div.current || mapa.current) return
      L.current = leaflet
      const m = leaflet.map(div.current, { zoomControl: true }).setView([40.35, -3.75], 9)
      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" })
        .addTo(m)
      capa.current = leaflet.layerGroup().addTo(m)
      mapa.current = m
      // fuerza un re-render de marcadores
      m.fire("moveend")
      setTimeout(() => m.invalidateSize(), 150)
      ;(div.current as any).__listo = true
      window.dispatchEvent(new Event("flota-mapa-listo"))
    })()
    return () => {
      vivo = false
      mapa.current?.remove()
      mapa.current = null
    }
  }, [])

  // Pintar marcadores y trazado
  useEffect(() => {
    const pintar = () => {
      const leaflet = L.current
      const m = mapa.current
      const g = capa.current
      if (!leaflet || !m || !g) return
      g.clearLayers()
      const pts: [number, number][] = []
      if (trazado && trazado.length > 1) {
        const ll = trazado.map((p) => [p.lat, p.lng] as [number, number])
        leaflet.polyline(ll, { color: "#2563eb", weight: 4, opacity: 0.8 }).addTo(g)
        pts.push(...ll)
      }
      for (const mk of marcadores) {
        const sel = mk.id === seleccionado
        let html = ""
        let size: [number, number] = [34, 34]
        if (mk.tipo === "destino") {
          html = `<div style="background:${mk.color};color:#fff;border:2px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);width:26px;height:26px;box-shadow:0 1px 4px #0006"><span style="display:block;transform:rotate(45deg);text-align:center;line-height:22px;font-size:13px">📦</span></div>`
          size = [26, 26]
        } else if (mk.tipo === "parada") {
          html = `<div style="background:${mk.color};border:2px solid #fff;border-radius:50%;width:16px;height:16px;box-shadow:0 1px 3px #0006"></div>`
          size = [16, 16]
        } else {
          html = `<div style="position:relative;width:34px;height:34px;background:${mk.color};border:${sel ? 3 : 2}px solid ${sel ? "#111" : "#fff"};border-radius:50%;box-shadow:0 1px 5px #0007;display:flex;align-items:center;justify-content:center;font-size:17px">🚚${mk.rumbo != null ? `<span style="position:absolute;top:-7px;left:50%;margin-left:-5px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:9px solid ${mk.color};transform-origin:5px 24px;transform:rotate(${Math.round(mk.rumbo)}deg)"></span>` : ""}</div>`
        }
        const marker = leaflet
          .marker([mk.lat, mk.lng], { icon: leaflet.divIcon({ html, className: "", iconSize: size, iconAnchor: [size[0] / 2, size[1] / 2] }), zIndexOffset: sel ? 1000 : 0 })
          .addTo(g)
        marker.bindTooltip(esc(mk.etiqueta), { direction: "top", offset: [0, -size[1] / 2] })
        if (mk.popup) marker.bindPopup(mk.popup)
        marker.on("click", () => cb.current?.(mk.id))
        pts.push([mk.lat, mk.lng])
      }
      if (ajustar && pts.length && !ajustado.current) {
        m.fitBounds(pts, { padding: [40, 40], maxZoom: 15 })
        ajustado.current = true
      }
    }
    pintar()
    window.addEventListener("flota-mapa-listo", pintar)
    return () => window.removeEventListener("flota-mapa-listo", pintar)
  }, [marcadores, trazado, seleccionado, ajustar])

  // Al cambiar el trazado (otro día/vehículo) volver a encuadrar
  useEffect(() => {
    ajustado.current = false
  }, [trazado])

  // Centrar en el seleccionado
  useEffect(() => {
    const m = mapa.current
    const mk = marcadores.find((x) => x.id === seleccionado)
    if (m && mk) m.panTo([mk.lat, mk.lng])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccionado])

  return <div ref={div} style={{ height: altura, width: "100%" }} className="rounded-lg border z-0" />
}

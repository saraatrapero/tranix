"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getFacturas } from "@/app/actions/facturacion-actions"
import { getFacturasProveedor } from "@/app/actions/facturas-proveedor-actions"

const eur = (n: number) => `€${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const eur0 = (n: number) => `€${Math.round(n).toLocaleString("es-ES")}`
const num = (v: unknown) => Number(v) || 0
const dia = (v: unknown) => (v ? String(v).slice(0, 10) : "")
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

type Periodo = "mes" | "trimestre" | "anio" | "12m"

function rango(p: Periodo, hoy: Date): [string, string] {
  const y = hoy.getFullYear()
  const m = hoy.getMonth()
  const f = (d: Date) => d.toISOString().slice(0, 10)
  if (p === "mes") return [f(new Date(Date.UTC(y, m, 1))), f(new Date(Date.UTC(y, m + 1, 0)))]
  if (p === "trimestre") {
    const q = Math.floor(m / 3) * 3
    return [f(new Date(Date.UTC(y, q, 1))), f(new Date(Date.UTC(y, q + 3, 0)))]
  }
  if (p === "anio") return [`${y}-01-01`, `${y}-12-31`]
  return [f(new Date(Date.UTC(y, m - 11, 1))), f(new Date(Date.UTC(y, m + 1, 0)))]
}

function Kpi({ titulo, valor, nota, tono }: { titulo: string; valor: string; nota?: string; tono?: "ok" | "mal" | "aviso" }) {
  const color = tono === "mal" ? "text-red-600" : tono === "ok" ? "text-green-600" : tono === "aviso" ? "text-orange-600" : "text-gray-900"
  return (
    <Card className="bg-white">
      <CardContent className="p-4">
        <p className="text-xs text-gray-500">{titulo}</p>
        <p className={`text-xl font-bold mt-1 ${color}`}>{valor}</p>
        {nota && <p className="text-xs text-gray-500 mt-1">{nota}</p>}
      </CardContent>
    </Card>
  )
}

export function FacturacionResumen() {
  const [emitidas, setEmitidas] = useState<any[]>([])
  const [recibidas, setRecibidas] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState("")
  const [periodo, setPeriodo] = useState<Periodo>("trimestre")

  useEffect(() => {
    Promise.all([getFacturas().catch(() => null), getFacturasProveedor({ limite: 1000 }).catch(() => null)])
      .then(([e, r]: any[]) => {
        setEmitidas(e?.success ? e.data || [] : [])
        setRecibidas(r?.success ? r.data || [] : [])
        if (!e?.success) setAviso(e?.error || "No se pudieron cargar las facturas emitidas")
      })
      .finally(() => setCargando(false))
  }, [])

  const d = useMemo(() => {
    const hoy = new Date()
    const hoyS = hoy.toISOString().slice(0, 10)
    const [desde, hasta] = rango(periodo, hoy)
    const validas = emitidas.filter((f) => f.estado !== "cancelada")
    const enP = validas.filter((f) => dia(f.fecha_emision) >= desde && dia(f.fecha_emision) <= hasta)
    const recP = recibidas.filter((f) => dia(f.fecha_expedicion) >= desde && dia(f.fecha_expedicion) <= hasta)

    const facturado = enP.reduce((s, f) => s + num(f.total), 0)
    const cobrado = enP.filter((f) => f.estado === "pagada").reduce((s, f) => s + num(f.total), 0)
    const baseVentas = enP.reduce((s, f) => s + (f.subtotal != null ? num(f.subtotal) : num(f.total) - num(f.iva)), 0)
    const ivaRep = enP.reduce((s, f) => s + num(f.iva), 0)
    const gastos = recP.reduce((s, f) => s + num(f.total_factura), 0)
    const baseCompras = recP.reduce((s, f) => s + num(f.base_imponible), 0)
    const ivaSop = recP.reduce((s, f) => s + num(f.cuota_iva_soportado), 0)

    // Deuda pendiente (todas, no solo el periodo) y antigüedad por fecha de vencimiento
    const pend = validas.filter((f) => f.estado !== "pagada")
    const dias = (f: any) => Math.floor((new Date(hoyS).getTime() - new Date(dia(f.fecha_vencimiento) || hoyS).getTime()) / 86400000)
    const tramos = { alDia: 0, d30: 0, d60: 0, d90: 0, mas90: 0 }
    for (const f of pend) {
      const t = num(f.total)
      const x = dias(f)
      if (x <= 0) tramos.alDia += t
      else if (x <= 30) tramos.d30 += t
      else if (x <= 60) tramos.d60 += t
      else if (x <= 90) tramos.d90 += t
      else tramos.mas90 += t
    }
    const pendiente = pend.reduce((s, f) => s + num(f.total), 0)
    const vencido = tramos.d30 + tramos.d60 + tramos.d90 + tramos.mas90

    // Próximos vencimientos (7 días) y vencidas más antiguas
    const en7 = new Date(hoy.getTime() + 7 * 86400000).toISOString().slice(0, 10)
    const proximas = pend.filter((f) => dia(f.fecha_vencimiento) >= hoyS && dia(f.fecha_vencimiento) <= en7).sort((a, b) => dia(a.fecha_vencimiento).localeCompare(dia(b.fecha_vencimiento)))
    const vencidas = pend.filter((f) => dia(f.fecha_vencimiento) && dia(f.fecha_vencimiento) < hoyS).sort((a, b) => dia(a.fecha_vencimiento).localeCompare(dia(b.fecha_vencimiento)))

    // Top deudores
    const deudores = new Map<string, { nombre: string; total: number; vencido: number }>()
    for (const f of pend) {
      const nombre = `${f.cliente?.nombre || ""} ${f.cliente?.apellidos || ""}`.trim() || f.cliente?.empresa || "Sin cliente"
      const g = deudores.get(f.cliente_id || nombre) ?? { nombre, total: 0, vencido: 0 }
      g.total += num(f.total)
      if (dia(f.fecha_vencimiento) && dia(f.fecha_vencimiento) < hoyS) g.vencido += num(f.total)
      deudores.set(f.cliente_id || nombre, g)
    }
    const topDeudores = [...deudores.values()].sort((a, b) => b.total - a.total).slice(0, 5)

    // Top proveedores del periodo
    const provs = new Map<string, { nombre: string; total: number; n: number }>()
    for (const f of recP) {
      const k = (f.nif_proveedor || f.nombre_proveedor || "?").toString().toUpperCase()
      const g = provs.get(k) ?? { nombre: f.nombre_proveedor || "Sin proveedor", total: 0, n: 0 }
      g.total += num(f.total_factura)
      g.n++
      provs.set(k, g)
    }
    const topProveedores = [...provs.values()].sort((a, b) => b.total - a.total).slice(0, 5)

    // Evolución últimos 12 meses (emitido vs recibido, por base imponible)
    const meses: { clave: string; etiqueta: string; ventas: number; compras: number }[] = []
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)
      meses.push({ clave: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`, etiqueta: MESES[dt.getMonth()], ventas: 0, compras: 0 })
    }
    for (const f of validas) {
      const m = meses.find((x) => x.clave === dia(f.fecha_emision).slice(0, 7))
      if (m) m.ventas += f.subtotal != null ? num(f.subtotal) : num(f.total) - num(f.iva)
    }
    for (const f of recibidas) {
      const m = meses.find((x) => x.clave === dia(f.fecha_expedicion).slice(0, 7))
      if (m) m.compras += num(f.base_imponible)
    }
    const maxMes = Math.max(1, ...meses.map((m) => Math.max(m.ventas, m.compras)))

    return {
      desde, hasta, facturado, cobrado, baseVentas, ivaRep, gastos, baseCompras, ivaSop, pendiente, vencido, tramos,
      proximas, vencidas, topDeudores, topProveedores, meses, maxMes,
      nEmitidas: enP.length, nRecibidas: recP.length,
      cobro: facturado > 0 ? (cobrado / facturado) * 100 : 0,
    }
  }, [emitidas, recibidas, periodo])

  if (cargando) return <p className="text-sm text-gray-500">Cargando resumen...</p>

  const resultado = d.baseVentas - d.baseCompras
  const saldoIva = d.ivaRep - d.ivaSop
  const tramosLista: [string, number, string][] = [
    ["Al día", d.tramos.alDia, "bg-green-500"],
    ["1–30 días", d.tramos.d30, "bg-yellow-400"],
    ["31–60 días", d.tramos.d60, "bg-orange-400"],
    ["61–90 días", d.tramos.d90, "bg-red-400"],
    ["+90 días", d.tramos.mas90, "bg-red-700"],
  ]
  const maxTramo = Math.max(1, ...tramosLista.map((t) => t[1]))

  return (
    <div className="space-y-6">
      {aviso && <p className="text-sm text-red-600">{aviso}</p>}

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          {new Date(d.desde).toLocaleDateString("es-ES")} – {new Date(d.hasta).toLocaleDateString("es-ES")}
        </p>
        <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
          <SelectTrigger className="w-44 bg-white"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="mes">Este mes</SelectItem>
            <SelectItem value="trimestre">Este trimestre</SelectItem>
            <SelectItem value="anio">Este año</SelectItem>
            <SelectItem value="12m">Últimos 12 meses</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi titulo="Facturado" valor={eur(d.facturado)} nota={`${d.nEmitidas} facturas · cobrado ${d.cobro.toFixed(0)}%`} />
        <Kpi titulo="Pendiente de cobro" valor={eur(d.pendiente)} nota="Todas las facturas sin pagar" tono={d.pendiente > 0 ? "aviso" : "ok"} />
        <Kpi titulo="Vencido" valor={eur(d.vencido)} nota="Ya pasó su fecha de vencimiento" tono={d.vencido > 0 ? "mal" : "ok"} />
        <Kpi titulo="Gastos (proveedores)" valor={eur(d.gastos)} nota={`${d.nRecibidas} facturas recibidas`} />
        <Kpi titulo="Resultado (base)" valor={eur(resultado)} nota="Ventas − compras, sin IVA" tono={resultado >= 0 ? "ok" : "mal"} />
        <Kpi titulo="IVA repercutido" valor={eur(d.ivaRep)} nota="Cobrado a clientes" />
        <Kpi titulo="IVA soportado" valor={eur(d.ivaSop)} nota="Pagado a proveedores" />
        <Kpi titulo="IVA a ingresar (aprox.)" valor={eur(saldoIva)} nota={saldoIva >= 0 ? "A pagar a Hacienda" : "A compensar"} tono={saldoIva > 0 ? "aviso" : "ok"} />
      </div>

      <Card className="bg-white">
        <CardHeader><CardTitle className="text-base">Ventas y compras, últimos 12 meses (sin IVA)</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-end gap-1 h-40">
            {d.meses.map((m) => (
              <div key={m.clave} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                <div className="flex items-end gap-0.5 h-32 w-full justify-center">
                  <div className="w-1/2 bg-blue-600 rounded-t" style={{ height: `${(m.ventas / d.maxMes) * 100}%` }} title={`Ventas ${eur(m.ventas)}`} />
                  <div className="w-1/2 bg-orange-400 rounded-t" style={{ height: `${(m.compras / d.maxMes) * 100}%` }} title={`Compras ${eur(m.compras)}`} />
                </div>
                <span className="text-[10px] text-gray-500">{m.etiqueta}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-4 mt-2 text-xs text-gray-600">
            <span><span className="inline-block w-2 h-2 bg-blue-600 mr-1" />Ventas</span>
            <span><span className="inline-block w-2 h-2 bg-orange-400 mr-1" />Compras</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="bg-white">
          <CardHeader><CardTitle className="text-base">Antigüedad de la deuda</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {tramosLista.map(([nombre, valor, color]) => (
              <div key={nombre} className="text-sm">
                <div className="flex justify-between"><span>{nombre}</span><span className="font-medium">{eur0(valor)}</span></div>
                <div className="h-2 bg-gray-100 rounded"><div className={`h-2 rounded ${color}`} style={{ width: `${(valor / maxTramo) * 100}%` }} /></div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardHeader><CardTitle className="text-base">Clientes que más deben</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {d.topDeudores.length === 0 && <p className="text-sm text-gray-500">Sin deuda pendiente.</p>}
            {d.topDeudores.map((c) => (
              <div key={c.nombre} className="flex justify-between text-sm">
                <span className="truncate pr-2">{c.nombre}</span>
                <span className="shrink-0"><b>{eur0(c.total)}</b>{c.vencido > 0 && <span className="text-red-600 text-xs ml-2">{eur0(c.vencido)} vencido</span>}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardHeader><CardTitle className="text-base">Vencen en los próximos 7 días</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {d.proximas.length === 0 && <p className="text-sm text-gray-500">Ninguna.</p>}
            {d.proximas.slice(0, 8).map((f) => (
              <div key={f.id} className="flex justify-between text-sm">
                <span className="truncate pr-2">{f.numero_factura} · {new Date(dia(f.fecha_vencimiento)).toLocaleDateString("es-ES")}</span>
                <b className="shrink-0">{eur0(num(f.total))}</b>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardHeader><CardTitle className="text-base">Más vencidas ({d.vencidas.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {d.vencidas.length === 0 && <p className="text-sm text-gray-500">Ninguna.</p>}
            {d.vencidas.slice(0, 8).map((f) => (
              <div key={f.id} className="flex justify-between text-sm">
                <span className="truncate pr-2">{f.numero_factura} · {new Date(dia(f.fecha_vencimiento)).toLocaleDateString("es-ES")}</span>
                <b className="shrink-0 text-red-600">{eur0(num(f.total))}</b>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-white lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Proveedores con más gasto en el periodo</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {d.topProveedores.length === 0 && <p className="text-sm text-gray-500">No hay facturas recibidas en este periodo.</p>}
            {d.topProveedores.map((p) => (
              <div key={p.nombre} className="flex justify-between text-sm">
                <span className="truncate pr-2">{p.nombre} <span className="text-xs text-gray-500">({p.n})</span></span>
                <b className="shrink-0">{eur0(p.total)}</b>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

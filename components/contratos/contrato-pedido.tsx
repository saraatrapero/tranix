"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2 } from "lucide-react"
import { getContratoDatos, firmarContrato } from "@/app/actions/contratos-actions"

const eur = (n: number) => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const fecha = (f?: string) => (f ? new Date(f).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : "—")

export function ContratoPedido({ pedidoId }: { pedidoId: string }) {
  const [d, setD] = useState<any>(null)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [firmante, setFirmante] = useState("")
  const [guardando, setGuardando] = useState(false)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const dibujando = useRef(false)
  const hayTrazo = useRef(false)

  const cargar = async () => {
    const r: any = await getContratoDatos(pedidoId)
    if (!r.success) return setError(r.error || "No se pudo cargar el pedido")
    setD(r)
    setFirmante(r.contrato?.firmante || r.pedido.cliente || "")
    if (r.aviso) setAviso(r.aviso)
  }
  useEffect(() => {
    cargar()
  }, [])

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = lienzo.current!
    const b = c.getBoundingClientRect()
    return { x: ((e.clientX - b.left) / b.width) * c.width, y: ((e.clientY - b.top) / b.height) * c.height }
  }
  const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = lienzo.current!.getContext("2d")!
    dibujando.current = true
    const p = punto(e)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    lienzo.current!.setPointerCapture(e.pointerId)
  }
  const trazar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dibujando.current) return
    const ctx = lienzo.current!.getContext("2d")!
    ctx.lineWidth = 3
    ctx.lineCap = "round"
    ctx.strokeStyle = "#111827"
    const p = punto(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    hayTrazo.current = true
  }
  const limpiar = () => {
    const c = lienzo.current
    if (c) c.getContext("2d")!.clearRect(0, 0, c.width, c.height)
    hayTrazo.current = false
  }

  const guardar = async () => {
    if (!hayTrazo.current) return setAviso("Dibuja la firma primero")
    setGuardando(true)
    const r = await firmarContrato(pedidoId, firmante, lienzo.current!.toDataURL("image/png"))
    setGuardando(false)
    setAviso(r.success ? "Contrato firmado y guardado" : r.error || "No se pudo guardar")
    if (r.success) cargar()
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!d) return <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando...</p>
  const { empresa: e, pedido: p, contrato } = d

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button variant="outline" onClick={() => window.print()}>Imprimir / guardar PDF</Button>
        {aviso && <span className="text-sm bg-indigo-50 border border-indigo-200 rounded px-3 py-1.5 text-indigo-900">{aviso}</span>}
      </div>

      <article className="bg-white text-gray-900 border border-gray-200 rounded-lg p-8 max-w-3xl space-y-5 text-sm leading-relaxed print:border-0 print:p-0">
        <header className="text-center">
          <h2 className="text-xl font-bold">CONTRATO DE ALQUILER DE MATERIAL</h2>
          <p className="text-gray-600">Pedido {p.numero}</p>
        </header>

        <section>
          <p>
            <strong>ARRENDADOR:</strong> {e.nombre}{e.nif ? `, NIF ${e.nif}` : ""}{e.direccion ? `, con domicilio en ${e.direccion}` : ""}.
          </p>
          <p>
            <strong>ARRENDATARIO:</strong> {p.cliente}{p.empresaCliente ? ` (${p.empresaCliente})` : ""}{p.nif ? `, NIF ${p.nif}` : ""}{p.telefono ? `, tel. ${p.telefono}` : ""}{p.email ? `, ${p.email}` : ""}.
          </p>
        </section>

        <section>
          <h3 className="font-semibold">1. Objeto y periodo</h3>
          <p>
            El arrendador cede en alquiler al arrendatario el material que se detalla, para el evento «{p.evento || "—"}», con entrega el {fecha(p.inicio)} y devolución el {fecha(p.fin)}
            {p.direccion ? `, en ${p.direccion}` : ""}.
          </p>
          <table className="w-full mt-2 border-collapse">
            <thead><tr className="border-b border-gray-300 text-left"><th className="py-1">Artículo</th><th className="text-right">Cant.</th><th className="text-right">Precio</th><th className="text-right">Importe</th></tr></thead>
            <tbody>
              {p.items.map((i: any, k: number) => (
                <tr key={k} className="border-b border-gray-100"><td className="py-1">{i.nombre}</td><td className="text-right">{i.cantidad}</td><td className="text-right">{eur(i.precio)}</td><td className="text-right">{eur(i.subtotal)}</td></tr>
              ))}
              {p.extras.map((x: any, k: number) => (
                <tr key={"x" + k} className="border-b border-gray-100"><td className="py-1" colSpan={3}>{x.nombre}</td><td className="text-right">{eur(x.subtotal)}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={3} className="text-right pt-2">Base imponible</td><td className="text-right pt-2">{eur(p.subtotal)}</td></tr>
              <tr><td colSpan={3} className="text-right">IVA</td><td className="text-right">{eur(p.iva)}</td></tr>
              <tr className="font-bold"><td colSpan={3} className="text-right">TOTAL</td><td className="text-right">{eur(p.total)}</td></tr>
            </tfoot>
          </table>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">2. Condiciones</h3>
          <p><strong>Estado del material.</strong> El arrendatario recibe el material en buen estado y se compromete a devolverlo en las mismas condiciones, salvo el desgaste normal por un uso adecuado.</p>
          <p><strong>Responsabilidad.</strong> El arrendatario responde de la pérdida, robo, rotura o deterioro del material desde la entrega hasta su devolución, y abonará su coste de reparación o reposición según tarifa del arrendador.</p>
          <p><strong>Uso.</strong> El material solo podrá usarse para el fin y lugar indicados, sin cederlo a terceros ni modificarlo.</p>
          <p><strong>Devolución.</strong> La devolución fuera de plazo se facturará por los días adicionales de alquiler. El material sucio podrá conllevar un cargo de limpieza.</p>
          <p><strong>Pago y fianza.</strong> El pago se efectuará según lo acordado en el pedido. Si se ha constituido fianza, se devolverá tras comprobar el material, descontando en su caso los daños.</p>
          <p><strong>Cancelación.</strong> Las cancelaciones deberán comunicarse con antelación; el arrendador podrá retener los importes ya incurridos.</p>
          <p className="text-xs text-gray-500">Modelo genérico de contrato. Conviene que lo revise tu asesor para adaptarlo a tus condiciones legales.</p>
        </section>

        <section className="grid grid-cols-2 gap-8 pt-4">
          <div>
            <p className="font-semibold">El arrendador</p>
            <div className="h-24 border-b border-gray-400" />
            <p className="text-xs text-gray-500 mt-1">{e.nombre}</p>
          </div>
          <div>
            <p className="font-semibold">El arrendatario</p>
            {contrato?.firma ? (
              <>
                <img src={contrato.firma} alt="Firma del arrendatario" className="h-24 border-b border-gray-400" />
                <p className="text-xs text-gray-500 mt-1">{contrato.firmante} · firmado el {fecha(contrato.firmado_en)}</p>
              </>
            ) : (
              <>
                <div className="h-24 border-b border-gray-400" />
                <p className="text-xs text-gray-500 mt-1">{p.cliente}</p>
              </>
            )}
          </div>
        </section>
      </article>

      <div className="max-w-3xl border border-gray-200 rounded-lg bg-white p-4 space-y-3 print:hidden">
        <h3 className="font-semibold">{contrato?.firma ? "Volver a firmar" : "Firma del arrendatario"}</h3>
        <Input placeholder="Nombre de quien firma" value={firmante} onChange={(ev) => setFirmante(ev.target.value)} />
        <canvas
          ref={lienzo}
          width={700}
          height={200}
          className="w-full h-40 border border-dashed border-gray-400 rounded bg-white touch-none"
          onPointerDown={empezar}
          onPointerMove={trazar}
          onPointerUp={() => (dibujando.current = false)}
          onPointerLeave={() => (dibujando.current = false)}
        />
        <div className="flex gap-2">
          <Button onClick={guardar} disabled={guardando}>{guardando ? "Guardando..." : "Guardar firma"}</Button>
          <Button variant="outline" onClick={limpiar}>Borrar</Button>
        </div>
      </div>
    </div>
  )
}

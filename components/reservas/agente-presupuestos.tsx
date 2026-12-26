"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Sparkles, Loader2, Trash2, Plus } from "lucide-react"
import { toast } from "sonner"
import { proponerPresupuesto, type PropuestaPresupuesto } from "@/app/actions/agente-presupuestos-actions"
import { createReserva } from "@/app/actions/reservas-actions"
import { enviarPresupuestoReserva } from "@/app/actions/presupuesto-email-actions"
import { getArticulos } from "@/app/actions/articulos-actions"
import { diasAlquiler, importeLinea, tarifaArticulo } from "@/lib/importes"

export function AgentePresupuestos() {
  const router = useRouter()
  const [texto, setTexto] = useState("")
  const [fechaInicio, setFechaInicio] = useState("")
  const [fechaFin, setFechaFin] = useState("")
  const [cargando, setCargando] = useState(false)
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState("")
  const [p, setP] = useState<PropuestaPresupuesto | null>(null)
  const [nombre, setNombre] = useState("")
  const [email, setEmail] = useState("")
  const [telefono, setTelefono] = useState("")
  const [enviarEmail, setEnviarEmail] = useState(false)
  const [catalogo, setCatalogo] = useState<any[] | null>(null)
  const [busqueda, setBusqueda] = useState("")
  const [extras, setExtras] = useState<Array<{ nombre: string; precio: number; cantidad: number; tipo: "fijo" | "por_dia" }>>([])
  const [exNombre, setExNombre] = useState("")
  const [exPrecio, setExPrecio] = useState("")
  const [exCantidad, setExCantidad] = useState("1")
  const [exTipo, setExTipo] = useState<"fijo" | "por_dia">("fijo")

  const cargarCatalogo = async () => {
    if (catalogo) return
    const r: any = await getArticulos()
    setCatalogo(r?.success && Array.isArray(r.data) ? r.data.filter((a: any) => a.activo !== false) : [])
  }

  const anadirArticulo = (a: any) => {
    setP((prev) => {
      if (!prev) return prev
      const id = String(a.id)
      if (prev.lineas.some((l) => l.articulo_id === id)) {
        return { ...prev, lineas: prev.lineas.map((l) => (l.articulo_id === id ? { ...l, cantidad: l.cantidad + 1 } : l)) }
      }
      return {
        ...prev,
        lineas: [
          ...prev.lineas,
          {
            articulo_id: id,
            articulo_codigo: String(a.codigo ?? ""),
            articulo_nombre: String(a.nombre),
            cantidad: 1,
            ...tarifaArticulo(a),
            disponibles: null,
            motivo: "Añadido manualmente",
          },
        ],
      }
    })
    setBusqueda("")
  }

  const anadirExtra = () => {
    const precio = parseFloat(exPrecio.replace(",", "."))
    const cantidad = Math.max(1, parseInt(exCantidad, 10) || 1)
    if (!exNombre.trim() || !Number.isFinite(precio) || precio < 0) return toast.error("Indica concepto e importe del extra")
    setExtras((e) => [...e, { nombre: exNombre.trim(), precio, cantidad, tipo: exTipo }])
    setExNombre("")
    setExPrecio("")
    setExCantidad("1")
  }

  const proponer = async () => {
    setError("")
    setCargando(true)
    try {
      const r = await proponerPresupuesto(texto, fechaInicio || undefined, fechaFin || undefined)
      if (!r.success || !r.data) {
        setError(r.error || "No se pudo generar la propuesta")
        return
      }
      setP(r.data)
      setNombre(r.data.cliente_nombre || "")
      setEmail(r.data.cliente_email || "")
      if (r.data.cliente_telefono) setTelefono(r.data.cliente_telefono)
      setEnviarEmail(!!r.data.enviar_por_email)
      if (r.data.fecha_inicio) setFechaInicio(r.data.fecha_inicio)
      if (r.data.fecha_fin) setFechaFin(r.data.fecha_fin)
    } catch {
      setError("Error de conexión con el asistente")
    } finally {
      setCargando(false)
    }
  }

  const cambiarCantidad = (id: string, cantidad: number) =>
    setP((prev) =>
      prev ? { ...prev, lineas: prev.lineas.map((l) => (l.articulo_id === id ? { ...l, cantidad: Math.max(1, cantidad || 1) } : l)) } : prev,
    )
  const quitar = (id: string) => setP((prev) => (prev ? { ...prev, lineas: prev.lineas.filter((l) => l.articulo_id !== id) } : prev))

  const dias =
    fechaInicio && fechaFin && fechaFin >= fechaInicio
      ? diasAlquiler(fechaInicio, fechaFin)
      : 1
  const totalExtras = extras.reduce((s, x) => s + x.precio * x.cantidad * (x.tipo === "por_dia" ? dias : 1), 0)
  const total = p ? p.lineas.reduce((s, l) => s + importeLinea(l, fechaInicio, fechaFin), 0) + totalExtras : 0
  const coincidencias =
    catalogo && busqueda.trim().length >= 2
      ? catalogo.filter((a) => `${a.nombre} ${a.codigo ?? ""}`.toLowerCase().includes(busqueda.trim().toLowerCase())).slice(0, 8)
      : []

  const crear = async () => {
    if (!p) return
    if (!nombre.trim() || !email.trim()) return toast.error("Indica nombre y email del cliente")
    if (!fechaInicio || !fechaFin || fechaFin < fechaInicio) return toast.error("Revisa las fechas")
    if (p.lineas.length === 0) return toast.error("No hay artículos en el presupuesto")
    setCreando(true)
    try {
      const r: any = await createReserva({
        cliente_nombre: nombre.trim(),
        cliente_email: email.trim(),
        cliente_telefono: telefono.trim() || undefined,
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        nombre_evento: p.nombre_evento,
        notas: p.notas,
        extras: extras.map((x) => ({ nombre: x.nombre, tipo_calculo: x.tipo, precio_unitario: x.precio, cantidad: x.cantidad })),
        items: p.lineas.map((l) => ({
          articulo_id: l.articulo_id,
          articulo_codigo: l.articulo_codigo,
          articulo_nombre: l.articulo_nombre,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
          tipo_facturacion: l.tipo_facturacion,
          unidad_facturacion: l.unidad_facturacion,
        })),
      })
      if (r?.success) {
        toast.success("Reserva creada")
        if (enviarEmail && r.data?.id) {
          const e = await enviarPresupuestoReserva(r.data.id, email.trim())
          if (e.success) toast.success(`Presupuesto enviado a ${e.email}`)
          else toast.error(e.error || "No se pudo enviar el presupuesto")
        }
        router.push(r.data?.id ? `/reservas/${r.data.id}` : "/reservas")
      } else {
        toast.error(r?.error || "No se pudo crear la reserva")
      }
    } finally {
      setCreando(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Describe el evento
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            rows={5}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej.: Boda de 120 personas el 14 de junio en una finca. Mesas redondas, sillas doradas y mantelería blanca."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Fecha inicio (opcional)</Label>
              <Input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Fecha fin (opcional)</Label>
              <Input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} />
            </div>
          </div>
          <Button onClick={proponer} disabled={cargando || texto.trim().length < 10}>
            {cargando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
            {cargando ? "Preparando propuesta..." : "Proponer presupuesto"}
          </Button>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {p && (
        <Card>
          <CardHeader>
            <CardTitle>Propuesta (revísala antes de crear la reserva)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {p.avisos.map((a, i) => (
              <Alert key={i}>
                <AlertDescription>⚠ {a}</AlertDescription>
              </Alert>
            ))}
            {p.preguntas.length > 0 && (
              <div className="text-sm">
                <p className="font-medium">El asistente necesita saber:</p>
                <ul className="list-disc pl-5 text-muted-foreground">
                  {p.preguntas.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="space-y-2">
              {p.lineas.map((l) => (
                <div key={l.articulo_id} className="flex flex-wrap items-center gap-3 border rounded-md p-3">
                  <div className="flex-1 min-w-[180px]">
                    <p className="font-medium">{l.articulo_nombre}</p>
                    {l.motivo && <p className="text-xs text-muted-foreground">{l.motivo}</p>}
                    {l.disponibles !== null && (
                      <p className={`text-xs ${l.cantidad > l.disponibles ? "text-red-600" : "text-muted-foreground"}`}>
                        Disponibles: {l.disponibles}
                      </p>
                    )}
                  </div>
                  <Input
                    type="number"
                    min={1}
                    className="w-24"
                    value={l.cantidad}
                    onChange={(e) => cambiarCantidad(l.articulo_id, parseInt(e.target.value, 10))}
                  />
                  <span className="w-24 text-right text-sm">€{(l.cantidad * l.precio_unitario).toFixed(2)} {l.unidad_facturacion}</span>
                  <Button variant="ghost" size="sm" onClick={() => quitar(l.articulo_id)} aria-label="Quitar">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="border rounded-md p-3 space-y-3">
              <p className="text-sm font-medium">Añadir otro artículo del catálogo</p>
              <Input
                placeholder="Buscar por nombre o código..."
                value={busqueda}
                onFocus={cargarCatalogo}
                onChange={(e) => {
                  setBusqueda(e.target.value)
                  cargarCatalogo()
                }}
              />
              {coincidencias.map((a) => (
                <button
                  type="button"
                  key={a.id}
                  onClick={() => anadirArticulo(a)}
                  className="w-full flex items-center justify-between text-left text-sm border rounded px-3 py-2 hover:bg-muted"
                >
                  <span>{a.nombre}</span>
                  <span className="text-muted-foreground flex items-center gap-2">
                    €{tarifaArticulo(a).precio_unitario.toFixed(2)} {tarifaArticulo(a).unidad_facturacion} <Plus className="w-4 h-4" />
                  </span>
                </button>
              ))}
              {catalogo && busqueda.trim().length >= 2 && coincidencias.length === 0 && (
                <p className="text-xs text-muted-foreground">Sin resultados en el catálogo.</p>
              )}
            </div>

            <div className="border rounded-md p-3 space-y-3">
              <p className="text-sm font-medium">Añadir extra o concepto (transporte, montaje, personal...)</p>
              {extras.map((x, i) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  <span className="flex-1">
                    {x.nombre} · {x.cantidad} × €{x.precio.toFixed(2)} {x.tipo === "por_dia" ? "por día" : "(importe fijo)"}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setExtras((e) => e.filter((_, j) => j !== i))} aria-label="Quitar extra">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <Input className="col-span-2" placeholder="Concepto" value={exNombre} onChange={(e) => setExNombre(e.target.value)} />
                <Input placeholder="Precio €" inputMode="decimal" value={exPrecio} onChange={(e) => setExPrecio(e.target.value)} />
                <Input placeholder="Cant." inputMode="numeric" value={exCantidad} onChange={(e) => setExCantidad(e.target.value)} />
                <select
                  className="border rounded-md px-2 text-sm bg-background"
                  value={exTipo}
                  onChange={(e) => setExTipo(e.target.value as "fijo" | "por_dia")}
                >
                  <option value="fijo">Importe fijo</option>
                  <option value="por_dia">Por día</option>
                </select>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={anadirExtra}>
                <Plus className="w-4 h-4 mr-2" />
                Añadir extra
              </Button>
            </div>

            <p className="text-right font-semibold">
              Total estimado ({dias} {dias === 1 ? "día" : "días"}): €{total.toFixed(2)}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label>Nombre del cliente *</Label>
                <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Email *</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Teléfono</Label>
                <Input value={telefono} onChange={(e) => setTelefono(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={enviarEmail} onChange={(e) => setEnviarEmail(e.target.checked)} className="h-4 w-4" />
              Enviar el presupuesto por correo al cliente al crear la reserva
            </label>
            <Button onClick={crear} disabled={creando}>
              {creando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Crear reserva con esta propuesta
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

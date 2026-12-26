"use client"

import { useMemo, useState } from "react"
import { Combine, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { getArticulosParaSelector } from "@/app/actions/articulos-actions"
import { getArticulosParaUnificar, unificarArticulos } from "@/app/actions/unificar-articulos-actions"
import { claveFamilia } from "@/lib/familias"
import { codigosConflictivos, nombreSinNumero, proponerUnidades, type ArticuloOrigen, type UnidadPropuesta } from "@/lib/unificar-articulos"

const euros = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" })

/** Junta varias referencias del mismo material en un artículo con cantidad; cada una queda como unidad con su número. */
export function UnificarArticulos({ onHecho }: { onHecho: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [todos, setTodos] = useState<any[]>([])
  const [q, setQ] = useState("")
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState("")
  const [origen, setOrigen] = useState<ArticuloOrigen[] | null>(null)
  const [unidades, setUnidades] = useState<UnidadPropuesta[]>([])
  const [desde, setDesde] = useState<"referencia" | "nombre">("referencia")
  const [nombre, setNombre] = useState("")
  const [codigo, setCodigo] = useState("")
  const [hecho, setHecho] = useState("")

  const abrir = async () => {
    setAbierto(true)
    setSel(new Set())
    setQ("")
    setOrigen(null)
    setError("")
    setHecho("")
    setOcupado(true)
    const r = await getArticulosParaSelector()
    setOcupado(false)
    if (!r.success) return setError(r.error || "No se han podido cargar los artículos")
    setTodos(r.data)
  }

  const visibles = useMemo(() => {
    const palabras = q.trim() ? claveFamilia(q).split(" ") : []
    return todos
      .filter((a) => {
        const t = claveFamilia(`${a.nombre} ${a.codigo ?? ""} ${a.categoria ?? ""}`)
        return palabras.every((p) => t.includes(p))
      })
      .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es", { numeric: true }))
  }, [todos, q])

  const elegidos = todos.filter((a) => sel.has(a.id))
  const precios = [...new Set(elegidos.map((a) => Number(a.precio_dia) || 0))]
  const conflictos = codigosConflictivos(unidades)
  // Se queda como conjunto el que más unidades tenga
  const destino = origen?.reduce((a, b) => (b.unidades.length > a.unidades.length ? b : a))
  const precioDestino = Number(todos.find((a) => a.id === destino?.id)?.precio_dia) || 0

  const revisar = async () => {
    setError("")
    setOcupado(true)
    const r = await getArticulosParaUnificar([...sel])
    setOcupado(false)
    if (!r.success) return setError(r.error || "No se han podido cargar")
    setOrigen(r.data)
    setDesde("referencia")
    setUnidades(proponerUnidades(r.data, "referencia"))
    const n = nombreSinNumero(r.data[0]?.nombre || "")
    setNombre(n)
    setCodigo(claveFamilia(n).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase().slice(0, 50))
  }

  // La lista se recarga al cerrar: si se hiciera antes, desmontaría esta ventana sin enseñar el resultado
  const cerrar = () => {
    if (ocupado) return
    setAbierto(false)
    if (hecho) onHecho()
  }

  const confirmar = async () => {
    if (!destino) return
    setError("")
    setOcupado(true)
    const r = await unificarArticulos({ destino: destino.id, nombre, codigo, unidades })
    setOcupado(false)
    if (!r.success) return setError(r.error || "No se pudo unificar")
    setHecho(`Listo: «${nombre}» tiene ahora ${r.total} unidades, cada una con su número.`)
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={abrir}>
        <Combine className="mr-2 h-4 w-4" />
        Unificar artículos
      </Button>
      <Dialog open={abierto} onOpenChange={(v) => !v && cerrar()}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Unificar artículos</DialogTitle>
            <DialogDescription>Varias referencias del mismo material pasan a ser un solo artículo con cantidad. Cada una conserva su número como unidad.</DialogDescription>
          </DialogHeader>

          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {hecho ? (
            <>
              <p role="status">{hecho}</p>
              <Button onClick={cerrar}>Cerrar</Button>
            </>
          ) : !origen ? (
            <>
              <Input type="search" aria-label="Buscar artículos" placeholder="Por ejemplo: sanitario recirculación" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {visibles.length} encontrados · {sel.size} elegidos
                </span>
                <span className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={!q.trim() || !visibles.length} onClick={() => setSel(new Set([...sel, ...visibles.map((a) => a.id)]))}>
                    Elegir todos los encontrados
                  </Button>
                  <Button variant="ghost" size="sm" disabled={!sel.size} onClick={() => setSel(new Set())}>
                    Quitar todos
                  </Button>
                </span>
              </div>
              <ul className="max-h-[45vh] space-y-1 overflow-y-auto">
                {visibles.slice(0, 500).map((a) => (
                  <li key={a.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded border px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={sel.has(a.id)}
                        onChange={() =>
                          setSel((s) => {
                            const n = new Set(s)
                            if (!n.delete(a.id)) n.add(a.id)
                            return n
                          })
                        }
                      />
                      <span className="min-w-0 flex-1">
                        {a.nombre} <span className="text-muted-foreground">· {a.codigo}</span>
                      </span>
                      <span className="whitespace-nowrap text-muted-foreground">{euros(Number(a.precio_dia) || 0)}/día</span>
                    </label>
                  </li>
                ))}
              </ul>
              <Button onClick={revisar} disabled={ocupado || sel.size < 2}>
                {ocupado && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Revisar antes de unificar
              </Button>
            </>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">
                  Nombre del conjunto
                  <Input className="mt-1" maxLength={200} value={nombre} onChange={(e) => setNombre(e.target.value)} />
                </label>
                <label className="text-sm">
                  Referencia del conjunto
                  <Input className="mt-1" maxLength={50} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
                </label>
              </div>
              {precios.length > 1 && (
                <p className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">
                  No todos tienen el mismo precio. El conjunto quedará a {euros(precioDestino)}/día; puedes cambiarlo después. Las reservas y pedidos ya hechos no cambian de precio.
                </p>
              )}
              <label className="text-sm">
                Número de cada unidad
                <select
                  className="mt-1 block h-10 w-full rounded-md border bg-background px-3"
                  value={desde}
                  onChange={(e) => {
                    const v = e.target.value as typeof desde
                    setDesde(v)
                    setUnidades(proponerUnidades(origen, v))
                  }}
                >
                  <option value="referencia">Usar la referencia que ya tiene</option>
                  <option value="nombre">Usar el número del final del nombre (p. ej. «31 01»)</option>
                </select>
              </label>
              <p className="text-sm">
                <strong>{unidades.length} unidades.</strong> Revisa los números; puedes corregirlos aquí.
              </p>
              <ul className="max-h-[35vh] space-y-1 overflow-y-auto">
                {unidades.map((u, i) => (
                  <li key={u.entidad_id || `${u.articulo_id}-${i}`} className="flex items-center gap-2 text-sm">
                    <Input
                      aria-label={`Número de ${u.origen}`}
                      aria-invalid={conflictos.has(u.codigo.trim())}
                      className="h-9 w-40 shrink-0 font-mono"
                      maxLength={50}
                      value={u.codigo}
                      onChange={(e) => setUnidades((l) => l.map((x, j) => (j === i ? { ...x, codigo: e.target.value } : x)))}
                    />
                    <span className="min-w-0 flex-1 text-muted-foreground">{u.origen}</span>
                  </li>
                ))}
              </ul>
              {conflictos.size > 0 && <p className="text-sm text-red-700">Hay números vacíos o repetidos: corrígelos para continuar.</p>}
              <p className="text-sm text-muted-foreground">
                Las reservas y pedidos que ya existen pasan al conjunto y conservan la referencia con la que se hicieron. No hay botón para deshacerlo: haz antes una copia de seguridad.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={confirmar} disabled={ocupado || conflictos.size > 0 || !nombre.trim() || !codigo.trim()}>
                  {ocupado && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Unificar {origen.length} artículos
                </Button>
                <Button variant="outline" disabled={ocupado} onClick={() => setOrigen(null)}>
                  Volver
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

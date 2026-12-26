"use client"

import { useEffect, useMemo, useState } from "react"
import { guardarEmpresaLicitaciones, guardarLicitacion, guardarSeguimiento } from "@/app/actions/licitaciones-actions"
import { BotonPdf, leerPdf } from "@/components/licitaciones/pdf"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CAMPOS_EMPRESA, descargarWord, normalizarEmpresa, pendientes, PLANTILLAS, rellenar, type DatosEmpresa, type Estado, type Licitacion } from "@/lib/licitaciones"
import { casillas, completar, leerImporte, preguntas, type Documento, type Pregunta, type Respuestas } from "@/lib/licitaciones-presentar"
import { Loader2 } from "lucide-react"

const NARANJA = "bg-orange-500 text-white hover:bg-orange-600"
const euros = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" })
const EMPRESA = new Set<string>(CAMPOS_EMPRESA.map(([k]) => `e:${k}`))

/** Pregunta lo que falta, rellena los documentos y los entrega en un solo Word. */
export function Presentarse({
  l,
  empresa,
  puedeGuardarEmpresa,
  onEmpresa,
  onCerrar,
}: {
  l: Licitacion & { estado: Estado; notas: string }
  empresa: DatosEmpresa
  puedeGuardarEmpresa: boolean
  onEmpresa: (d: DatosEmpresa) => void
  onCerrar: () => void
}) {
  // Los datos de empresa de partida no cambian mientras está abierto: así no desaparece una pregunta al guardarla
  const [base] = useState(empresa)
  const [elegidos, setElegidos] = useState<string[]>(PLANTILLAS.map((p) => p.id))
  const [anexos, setAnexos] = useState<Documento[]>([])
  const [r, setR] = useState<Respuestas>({ "o:tipo": "21", ...l.respuestas })
  const [paso, setPaso] = useState<"preguntas" | "documentos">("preguntas")
  const [textos, setTextos] = useState<{ id: string; titulo: string; texto: string }[]>([])
  const [revisado, setRevisado] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")

  const docs = useMemo<Documento[]>(
    () => [
      ...PLANTILLAS.filter((p) => elegidos.includes(p.id)).map((p) => ({ id: p.id, titulo: p.nombre, texto: rellenar(p.texto, base, l) })),
      ...anexos.map((a) => ({ ...a, texto: rellenar(a.texto, base, l) })),
    ],
    [elegidos, anexos, base, l],
  )
  const lista = preguntas(docs, r)
  const contestada = (p: Pregunta) => (p.clave === "o:importe" ? leerImporte(r[p.clave] || "") !== null : !!r[p.clave]?.trim())
  const faltan = lista.filter((p) => !contestada(p)).length
  const grupos = [
    ["Datos de la empresa", lista.filter((p) => EMPRESA.has(p.clave))],
    ["Tu oferta y esta licitación", lista.filter((p) => !EMPRESA.has(p.clave))],
  ] as const
  const huecos = textos.reduce((n, t) => n + pendientes(t.texto), 0)
  const expediente = l.expediente || r["l:expediente"]?.trim() || ""
  const precio = leerImporte(r["o:importe"] || "")

  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = antes
    }
  }, [])

  const poner = (clave: string, v: string) => setR((x) => ({ ...x, [clave]: v }))

  const subir = async (f: File) => {
    setLeyendo(true)
    setError("")
    const x = await leerPdf(f, "anexo")
    setLeyendo(false)
    if (!x.success) return setError(x.error || "No se pudo leer el anexo")
    setAnexos((a) => [...a, { id: `anexo${Date.now()}`, titulo: x.titulo, texto: x.texto, anexo: true }])
  }

  const continuar = async () => {
    setGuardando(true)
    setError("")
    setAviso("")
    try {
      const fallos: string[] = []
      const nuevos = Object.fromEntries(Object.entries(r).filter(([k, v]) => EMPRESA.has(k) && v.trim()).map(([k, v]) => [k.slice(2), v]))
      if (Object.keys(nuevos).length && puedeGuardarEmpresa) {
        const datos = normalizarEmpresa({ ...empresa, ...nuevos })
        const g = await guardarEmpresaLicitaciones(datos)
        if (g.success) onEmpresa(datos)
        else fallos.push("los datos de la empresa")
      }
      const propias = Object.fromEntries(Object.entries(r).filter(([k, v]) => k.startsWith("o:") && v.trim()))
      const g = await guardarLicitacion({ ...l, expediente, respuestas: propias })
      if (!g.success) fallos.push("las respuestas de esta licitación")
      else if (["nueva", "interesa"].includes(l.estado) && !(await guardarSeguimiento(l.id, "preparando", l.notas)).success) fallos.push("el estado «Preparando oferta»")
      if (fallos.length) setAviso(`Los documentos están listos, pero no se han podido guardar ${fallos.join(" ni ")} para la próxima vez.`)
    } catch {
      setAviso("Los documentos están listos, pero no se ha podido guardar lo contestado para la próxima vez.")
    } finally {
      setGuardando(false)
    }
    setTextos(docs.map((d) => ({ id: d.id, titulo: d.titulo, texto: completar(d, r) })))
    setRevisado(false)
    setPaso("documentos")
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3">
      <div role="dialog" aria-modal="true" aria-label="Presentarse" className="max-h-[92vh] w-full max-w-3xl space-y-4 overflow-auto rounded-xl bg-background p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold">Presentarse</h2>
            <p className="text-sm text-muted-foreground">{[l.objeto, l.organismo].filter(Boolean).join(" · ")}</p>
          </div>
          <Button type="button" variant="outline" onClick={onCerrar}>
            Cerrar
          </Button>
        </div>
        {l.sin_confirmar && <p className="text-sm text-orange-800">El plazo y los datos de esta licitación no están confirmados en la web oficial. Compruébalos antes de presentar la oferta.</p>}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        {paso === "preguntas" ? (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault()
              continuar()
            }}
          >
            <section className="space-y-2">
              <h3 className="font-semibold">1. Documentos</h3>
              {l.resumen.documentacion.length > 0 ? (
                <div className="rounded-md border p-3 text-sm">
                  <strong>El pliego pide:</strong>
                  <ul className="list-disc pl-5">
                    {l.resumen.documentacion.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Aún no se ha leído el pliego, así que no se sabe qué documentos exige exactamente. Puedes subirlo desde la ficha de la licitación.</p>
              )}
              {PLANTILLAS.map((p) => (
                <label key={p.id} className="flex min-h-10 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-orange-500"
                    checked={elegidos.includes(p.id)}
                    onChange={(e) => setElegidos(e.target.checked ? [...elegidos, p.id] : elegidos.filter((x) => x !== p.id))}
                  />
                  {p.nombre} (modelo general)
                </label>
              ))}
              {anexos.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">{a.titulo} (modelo del pliego)</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => setAnexos(anexos.filter((x) => x.id !== a.id))}>
                    Quitar
                  </Button>
                </div>
              ))}
              <BotonPdf texto="Añadir un modelo del pliego (PDF)" ocupado={leyendo} onFile={subir} />
              <p className="text-sm text-muted-foreground">Si el pliego trae su propio modelo, súbelo y desmarca el general equivalente.</p>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold">2. Lo que falta por saber</h3>
              {lista.length === 0 && docs.length > 0 && <p className="text-sm">No falta nada: ya están todos los datos.</p>}
              {grupos.map(
                ([titulo, ps]) =>
                  ps.length > 0 && (
                    <fieldset key={titulo} className="space-y-3 rounded-md border p-3">
                      <legend className="px-1 text-sm font-semibold">{titulo}</legend>
                      {EMPRESA.has(ps[0].clave) && (
                        <p className="text-sm text-muted-foreground">
                          {puedeGuardarEmpresa ? "Se guardan en «Datos de la empresa» y no se vuelven a preguntar." : "Solo se usan ahora: guardarlos exige permiso de Configuración."}
                        </p>
                      )}
                      {ps.map((p) => (
                        <label key={p.clave} className="block text-sm">
                          <span className="font-medium">{p.pregunta}</span>
                          {p.ayuda && <span className="block text-muted-foreground">{p.ayuda}</span>}
                          {p.clave === "o:mejoras ofertadas o «ninguna»" && l.resumen.mejoras.length > 0 && (
                            <span className="block text-muted-foreground">Puntúan: {l.resumen.mejoras.join("; ")}</span>
                          )}
                          {p.opciones ? (
                            <select className="mt-1 block h-10 w-full rounded-md border bg-background px-3" value={r[p.clave] || ""} onChange={(e) => poner(p.clave, e.target.value)}>
                              <option value="">Elige una opción</option>
                              {p.opciones.map((o) => (
                                <option key={o} value={o}>
                                  {o[0].toUpperCase() + o.slice(1)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Input className="mt-1" autoComplete="off" inputMode={p.clave === "o:importe" ? "decimal" : undefined} value={r[p.clave] || ""} onChange={(e) => poner(p.clave, e.target.value)} />
                          )}
                          {p.clave === "o:importe" && !!r[p.clave]?.trim() && precio === null && <span className="block text-red-700">Escribe solo el importe, por ejemplo 9.100,50</span>}
                          {p.clave === "o:importe" && precio !== null && l.importe !== null && precio > l.importe && (
                            <span className="block text-red-700">Supera el presupuesto base ({euros(l.importe)} sin IVA): lo normal es que excluyan la oferta.</span>
                          )}
                        </label>
                      ))}
                    </fieldset>
                  ),
              )}
              {docs
                .filter((d) => d.anexo && casillas(d).length)
                .map((d) => (
                  <fieldset key={d.id} className="space-y-1 rounded-md border p-3">
                    <legend className="px-1 text-sm font-semibold">Casillas de «{d.titulo}»</legend>
                    <p className="text-sm text-muted-foreground">Marca solo las que correspondan.</p>
                    {casillas(d).map((c) => (
                      <label key={c.clave} className="flex min-h-10 items-start gap-2 py-1 text-sm">
                        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-orange-500" checked={!!r[c.clave]} onChange={(e) => poner(c.clave, e.target.checked ? "x" : "")} />
                        {c.texto}
                      </label>
                    ))}
                  </fieldset>
                ))}
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" className={NARANJA} disabled={faltan > 0 || !docs.length || guardando || leyendo}>
                {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Preparar documentos
              </Button>
              {faltan > 0 && (
                <>
                  <span className="text-sm">{faltan === 1 ? "Falta 1 respuesta." : `Faltan ${faltan} respuestas.`}</span>
                  <Button type="button" variant="outline" disabled={guardando || leyendo} onClick={continuar}>
                    Hacer un borrador con huecos
                  </Button>
                </>
              )}
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {aviso && (
              <p role="status" className="text-sm text-orange-800">
                {aviso}
              </p>
            )}
            <p className="text-sm">
              {huecos ? (huecos === 1 ? "Queda 1 hueco sin rellenar, marcado en amarillo en el Word." : `Quedan ${huecos} huecos sin rellenar, marcados en amarillo en el Word.`) : "Todo relleno."} Puedes corregir aquí cualquier texto.
            </p>
            {textos.map((t) => (
              <label key={t.id} className="block text-sm font-semibold">
                {t.titulo}
                <textarea
                  className="mt-1 min-h-[30vh] w-full rounded-md border bg-background px-3 py-2 text-sm font-normal leading-relaxed"
                  value={t.texto}
                  onChange={(e) => setTextos(textos.map((x) => (x.id === t.id ? { ...x, texto: e.target.value } : x)))}
                />
              </label>
            ))}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-orange-500" checked={revisado} onChange={(e) => setRevisado(e.target.checked)} />
              He revisado los documentos y lo que declaran es cierto (solvencia, impuestos, Seguridad Social, grupo empresarial y precio).
            </label>
            <div className="flex flex-wrap gap-3">
              <Button type="button" className={NARANJA} disabled={!revisado} onClick={() => descargarWord(`Oferta ${l.organismo} ${expediente}`, ...textos.map((t) => t.texto))}>
                Descargar todo en un Word
              </Button>
              <Button type="button" variant="outline" onClick={() => setPaso("preguntas")}>
                Volver a las preguntas
              </Button>
              {l.fuente && (
                <Button asChild variant="outline">
                  <a href={l.fuente} target="_blank" rel="noopener noreferrer">
                    {l.sin_confirmar ? "Ver ficha (web no oficial)" : "Ver anuncio oficial"}
                  </a>
                </Button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">La app no presenta la oferta. Falta firmar los documentos y subirlos a la plataforma del organismo antes de que acabe el plazo.</p>
          </div>
        )}
      </div>
    </div>
  )
}

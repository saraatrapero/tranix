"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FileText, Loader2, RefreshCw, Upload } from "lucide-react"
import agenteData from "@/data/licitaciones/licitaciones.json"
import {
  getEmpresaLicitaciones,
  getEstadoBusqueda,
  getLicitaciones,
  guardarEmpresaLicitaciones,
  guardarLicitacion,
  guardarSeguimiento,
  type EstadoBusqueda,
  type FilaLicitacion,
} from "@/app/actions/licitaciones-actions"
import {
  APARTADOS,
  aWord,
  CAMPOS_EMPRESA,
  crearId,
  EPIGRAFES,
  ESTADOS,
  fusionar,
  normalizarLicitacion,
  pendientes,
  PLANTILLAS,
  rellenar,
  type DatosEmpresa,
  type Estado,
  type Licitacion,
} from "@/lib/licitaciones"
import { lugares, mismoAnuncio } from "@/lib/licitaciones-filtros"
import { epigrafes } from "@/lib/licitaciones-oficiales"

const DEL_AGENTE = (agenteData as unknown[]).map(normalizarLicitacion)
const MAX_MB = 4
const MODALIDADES: Record<string, string> = { alquiler: "Alquiler", servicio: "Servicio", compra: "Compra" }
const CERRADAS: Record<string, string> = { EV: "En evaluación", ADJ: "Adjudicada", RES: "Resuelta", ANUL: "Anulada" }
const EN_CURSO = ["interesa", "preparando", "presentada", "ganada"]

const OTROS = "Otros"
const SELECT = "h-10 max-w-full rounded-md border bg-background px-3 text-sm"

type Fila = Licitacion & { estado: Estado; notas: string }
type FiltroLista = "epigrafe" | "comunidad" | "provincia"

const epigrafesDe = (l: Licitacion): string[] => {
  const e = l.epigrafes ?? epigrafes({ objeto: l.objeto, lotes: [], cpv: [] })
  return e.length ? e : [OTROS]
}

const hoyISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
const dias = (s: string) => (s ? Math.round((Date.parse(s) - Date.parse(hoyISO())) / 864e5) : null)
const fd = (s: string) => s.split("-").reverse().join("/")
const euros = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" })

async function leerPdf(file: File, modo: "pliego" | "anexo"): Promise<any> {
  if (file.size > MAX_MB * 1024 * 1024) return { success: false, error: `El PDF supera los ${MAX_MB} MB. Prueba a dividirlo o a reducirlo.` }
  const fd = new FormData()
  fd.append("file", file)
  fd.append("modo", modo)
  try {
    const r = await fetch("/api/licitaciones/leer", { method: "POST", body: fd })
    return await r.json()
  } catch {
    return { success: false, error: "No se pudo leer el PDF. Inténtalo de nuevo." }
  }
}

type Tramo = { terminado: boolean; nuevas: number; ficheros: number; revisadoHasta: string; errores: string[]; fatal?: boolean }

/** Una llamada de búsqueda. El servidor va enviando una línea por cada fichero leído. */
async function buscarTramo(progreso: (t: Tramo) => void): Promise<Tramo> {
  const nada: Tramo = { terminado: false, nuevas: 0, ficheros: 0, revisadoHasta: "", errores: [] }
  let ultimo = nada
  try {
    const res = await fetch("/api/licitaciones/buscar", { method: "POST" })
    if (!res.ok || !res.body) {
      const r = await res.json().catch(() => null)
      return { ...nada, fatal: res.status < 500, errores: [r?.error || "No se pudo buscar"] }
    }
    const lector = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let resto = ""
    for (;;) {
      const { done, value } = await lector.read()
      if (done) break
      const lineas = (resto + value).split("\n")
      resto = lineas.pop() || ""
      for (const l of lineas) {
        if (!l.trim()) continue // línea vacía: solo mantiene viva la conexión
        const { fin, ...t } = JSON.parse(l)
        ultimo = t
        if (fin) return t
        progreso(t)
      }
    }
  } catch {
    // se trata abajo como corte
  }
  // Corte antes del final: lo leído ya está guardado y la siguiente llamada continúa
  return { ...ultimo, terminado: false, errores: ultimo.errores.length ? ultimo.errores : ["Se ha cortado la conexión. Pulsa «Buscar ahora» y seguirá donde lo dejó."] }
}

function BotonPdf({ texto, ocupado, onFile, principal }: { texto: string; ocupado: boolean; onFile: (f: File) => void; principal?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf"
        className="hidden"
        aria-label={texto}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) onFile(f)
        }}
      />
      <Button
        type="button"
        variant={principal ? "default" : "outline"}
        className={principal ? "bg-orange-500 text-white hover:bg-orange-600" : ""}
        disabled={ocupado}
        onClick={() => ref.current?.click()}
      >
        {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
        {ocupado ? "Leyendo…" : texto}
      </Button>
    </>
  )
}

export function LicitacionesPanel() {
  const [tab, setTab] = useState<"lista" | "empresa">("lista")
  const [filas, setFilas] = useState<FilaLicitacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [aviso, setAviso] = useState("")
  const [q, setQ] = useState("")
  const [estado, setEstado] = useState<"activas" | "todas" | Estado>("activas")
  const [modalidad, setModalidad] = useState("")
  const [filtro, setFiltro] = useState<Record<FiltroLista, string>>({ epigrafe: "", comunidad: "", provincia: "" })
  const [abierta, setAbierta] = useState("")
  const [busqueda, setBusqueda] = useState<EstadoBusqueda>({ hasta: "", error: "" })
  const [buscando, setBuscando] = useState("")
  const parar = useRef(false)
  const [leyendo, setLeyendo] = useState("")
  const [empresa, setEmpresa] = useState<DatosEmpresa>({})
  const [errorEmpresa, setErrorEmpresa] = useState("")
  const [documentos, setDocumentos] = useState<Fila | null>(null)

  const cargar = async () => {
    const r = await getLicitaciones()
    setFilas(r.data)
    if (!r.success) setError(r.error || "No se pudieron cargar las licitaciones")
    setCargando(false)
  }
  useEffect(() => {
    cargar()
    getEstadoBusqueda().then(setBusqueda)
    getEmpresaLicitaciones().then((r) => {
      setEmpresa(r.data)
      setErrorEmpresa(r.success ? "" : r.error || "")
    })
    return () => {
      parar.current = true
    }
  }, [])

  /** Repite la búsqueda por tramos hasta terminar; la primera vez son muchos ficheros. */
  const buscar = async () => {
    parar.current = false
    setError("")
    setAviso("")
    setBuscando("Conectando… puede tardar un par de minutos")
    let nuevas = 0
    let fallos = 0
    try {
      while (!parar.current) {
        const r = await buscarTramo(async (x) => {
          setBuscando(`Revisando anuncios del ${x.revisadoHasta ? new Date(x.revisadoHasta).toLocaleDateString("es-ES") : "…"} · ${nuevas + x.nuevas} encontradas`)
          await cargar()
        })
        nuevas += r.nuevas
        if (r.terminado) {
          setAviso(nuevas === 0 ? "Búsqueda terminada: no hay licitaciones nuevas." : `Búsqueda terminada: ${nuevas === 1 ? "1 licitación nueva" : `${nuevas} licitaciones nuevas`}.`)
          break
        }
        // Si no se ha podido leer nada se reintenta un par de veces; mientras avance, se sigue
        fallos = r.ficheros ? 0 : fallos + 1
        if (r.fatal || fallos >= 3) {
          setError(r.errores.join(" · ") || "No se pudo buscar")
          break
        }
        if (fallos) setBuscando(`La Plataforma no responde. Reintento ${fallos} de 2…`)
      }
    } finally {
      setBuscando("")
      await cargar()
      setBusqueda(await getEstadoBusqueda())
    }
  }

  const todas = useMemo<Fila[]>(() => {
    const m = new Map<string, Fila>(DEL_AGENTE.map((l) => [l.id, { ...l, estado: "nueva", notas: "" }]))
    for (const f of filas) {
      const base = f.datos || m.get(f.id)
      if (base) m.set(f.id, { ...base, estado: f.estado as Estado, notas: f.notas || "" })
    }
    // Lo que el agente encontró en otra web sobra cuando llega el anuncio oficial, salvo que ya se esté siguiendo
    const oficiales = [...m.values()].filter((l) => l.situacion)
    for (const l of [...m.values()])
      if (l.sin_confirmar && l.estado === "nueva" && !l.notas && oficiales.some((o) => mismoAnuncio(l, o))) m.delete(l.id)
    return [...m.values()].sort((a, b) => (a.fin_plazo || "9").localeCompare(b.fin_plazo || "9"))
  }, [filas])

  const base = todas.filter((l) => {
    const n = dias(l.fin_plazo)
    if (modalidad && l.modalidad && (modalidad === "sin-compra" ? l.modalidad === "compra" : l.modalidad !== modalidad)) return false
    if (estado === "activas" && l.situacion && CERRADAS[l.situacion] && !EN_CURSO.includes(l.estado)) return false
    if (estado === "activas" ? ["descartada", "perdida"].includes(l.estado) || (n !== null && n < 0 && !["presentada", "ganada"].includes(l.estado)) : estado !== "todas" && l.estado !== estado)
      return false
    const t = q.trim().toLowerCase()
    return !t || [l.objeto, l.organismo, l.provincia, l.expediente].join(" ").toLowerCase().includes(t)
  })
  const datosFiltro = new Map(base.map((l) => [l.id, { epigrafe: epigrafesDe(l), lugares: lugares(l.provincia) }]))
  /** `sin` deja fuera un filtro, para contar cuántas habría con cada una de sus opciones. */
  const cumple = (l: Fila, sin?: FiltroLista) => {
    const d = datosFiltro.get(l.id)!
    const [e, c, p] = (["epigrafe", "comunidad", "provincia"] as const).map((k) => (k === sin ? "" : filtro[k]))
    return (!e || d.epigrafe.includes(e)) && ((!c && !p) || d.lugares.some((x) => (!c || x.comunidad === c) && (!p || x.provincia === p)))
  }
  const lista = base.filter((l) => cumple(l))
  const opciones = (k: FiltroLista): [string, number][] => {
    const n = new Map<string, number>(k === "epigrafe" ? EPIGRAFES.map((e) => [e, 0]) : [])
    for (const l of base.filter((x) => cumple(x, k))) {
      const d = datosFiltro.get(l.id)!
      const v = k === "epigrafe" ? d.epigrafe : d.lugares.filter((x) => k === "comunidad" || !filtro.comunidad || x.comunidad === filtro.comunidad).map((x) => x[k])
      for (const x of new Set(v)) if (x) n.set(x, (n.get(x) || 0) + 1)
    }
    if (filtro[k] && !n.has(filtro[k])) n.set(filtro[k], 0)
    return k === "epigrafe" ? [...n] : [...n].sort((a, b) => a[0].localeCompare(b[0], "es"))
  }

  /** Lee un pliego. Con `sobre`, completa esa licitación; sin él, crea una nueva. */
  const leerPliego = async (file: File, sobre?: Fila) => {
    setError("")
    setAviso("")
    setLeyendo(sobre?.id || "nueva")
    try {
      const r = await leerPdf(file, "pliego")
      if (!r.success) return setError(r.error || "No se pudo leer el pliego")
      const leida: Licitacion = r.licitacion
      let destino = sobre as Licitacion | undefined
      if (!destino) {
        leida.id = crearId(leida)
        leida.alta = hoyISO()
        destino = todas.find((x) => x.id === leida.id)
      }
      const final = destino ? fusionar(destino, leida) : leida
      const g = await guardarLicitacion(final)
      if (!g.success) return setError(g.error || "No se pudo guardar")
      await cargar()
      setAbierta(final.id)
      setEstado("todas")
      setAviso("Pliego leído. Comprueba el plazo, los importes y las penalizaciones en el documento oficial antes de decidir.")
    } finally {
      setLeyendo("")
    }
  }

  const seguir = async (l: Fila, cambio: Partial<Pick<Fila, "estado" | "notas">>) => {
    setError("")
    const r = await guardarSeguimiento(l.id, cambio.estado ?? l.estado, cambio.notas ?? l.notas)
    if (!r.success) return setError(r.error || "No se pudo guardar")
    await cargar()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border bg-card p-1">
          {(
            [
              ["lista", `Licitaciones (${todas.length})`],
              ["empresa", "Datos de la empresa"],
            ] as const
          ).map(([t, n]) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === t ? "bg-foreground text-background" : ""}`}>
              {n}
            </button>
          ))}
        </div>
        {tab === "lista" && (
          <Button type="button" variant="outline" disabled={!!buscando} onClick={buscar}>
            {buscando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {buscando || "Buscar ahora"}
          </Button>
        )}
        {tab === "lista" && <BotonPdf principal texto="Añadir desde un pliego (PDF)" ocupado={leyendo === "nueva"} onFile={(f) => leerPliego(f)} />}
      </div>

      {tab === "lista" && (
        <p className="text-sm text-muted-foreground">
          {busqueda.hasta
            ? `Se buscan solas cada día en la Plataforma de Contratación del Sector Público y las plataformas autonómicas. Revisado todo lo publicado hasta el ${new Date(busqueda.hasta).toLocaleDateString("es-ES")}.`
            : "La primera búsqueda aún no ha terminado. Pulsa «Buscar ahora» y deja esta pantalla abierta: revisa los anuncios de los últimos 30 días y la Plataforma es lenta, así que puede tardar bastante. Verás las licitaciones según aparezcan; si la cierras, la próxima vez sigue donde se quedó."}
          {busqueda.error && <span className="block text-red-700">Último intento con fallo. {busqueda.error}</span>}
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {aviso && (
        <div role="status" className="rounded-md border border-orange-200 bg-orange-50 px-4 py-2 text-sm text-orange-800">
          {aviso}
        </div>
      )}

      {tab === "empresa" ? (
        <FormEmpresa datos={empresa} error={errorEmpresa} onGuardado={setEmpresa} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Input className="max-w-sm" placeholder="Buscar por objeto, organismo o provincia" value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label="Filtrar por estado" className="h-10 rounded-md border bg-background px-3 text-sm" value={estado} onChange={(e) => setEstado(e.target.value as any)}>
              <option value="activas">En plazo o presentadas</option>
              <option value="todas">Todas</option>
              {Object.entries(ESTADOS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select aria-label="Filtrar por tipo" className="h-10 rounded-md border bg-background px-3 text-sm" value={modalidad} onChange={(e) => setModalidad(e.target.value)}>
              <option value="">Alquiler, servicio y compra</option>
              <option value="sin-compra">Sin compras</option>
              <option value="alquiler">Solo alquiler</option>
            </select>
            {(
              [
                ["epigrafe", "Filtrar por epígrafe", "Todos los epígrafes"],
                ["comunidad", "Filtrar por comunidad autónoma", "Todas las comunidades"],
                ["provincia", "Filtrar por provincia", "Todas las provincias"],
              ] as const
            ).map(([k, etiqueta, todos]) => (
              <select
                key={k}
                aria-label={etiqueta}
                className={SELECT}
                value={filtro[k]}
                onChange={(e) => setFiltro({ ...filtro, [k]: e.target.value, ...(k === "comunidad" && { provincia: "" }) })}
              >
                <option value="">{todos}</option>
                {opciones(k).map(([v, n]) => (
                  <option key={v} value={v}>
                    {v} ({n})
                  </option>
                ))}
              </select>
            ))}
            {Object.values(filtro).some(Boolean) && (
              <Button type="button" variant="outline" onClick={() => setFiltro({ epigrafe: "", comunidad: "", provincia: "" })}>
                Quitar filtros
              </Button>
            )}
          </div>
          {!cargando && lista.length > 0 && <p className="text-sm text-muted-foreground">{lista.length === 1 ? "1 licitación" : `${lista.length} licitaciones`}</p>}
          {cargando ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
            </div>
          ) : lista.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
              {todas.length ? "No hay resultados con estos filtros." : "Todavía no hay licitaciones. Pulsa «Buscar ahora» o añade una con el PDF de su pliego."}
            </div>
          ) : (
            <div className="space-y-2">
              {lista.map((l) => (
                <Tarjeta
                  key={l.id}
                  l={l}
                  abierta={abierta === l.id}
                  onAbrir={() => setAbierta(abierta === l.id ? "" : l.id)}
                  leyendo={leyendo === l.id}
                  onPliego={(f) => leerPliego(f, l)}
                  onSeguir={(c) => seguir(l, c)}
                  onDocumentos={() => setDocumentos(l)}
                />
              ))}
            </div>
          )}
        </>
      )}
      {documentos && <Documentos l={documentos} empresa={empresa} errorEmpresa={errorEmpresa} onCerrar={() => setDocumentos(null)} />}
    </div>
  )
}

function Tarjeta({
  l,
  abierta,
  onAbrir,
  leyendo,
  onPliego,
  onSeguir,
  onDocumentos,
}: {
  l: Fila
  abierta: boolean
  onAbrir: () => void
  leyendo: boolean
  onPliego: (f: File) => void
  onSeguir: (c: Partial<Pick<Fila, "estado" | "notas">>) => void
  onDocumentos: () => void
}) {
  const [notas, setNotas] = useState(l.notas)
  useEffect(() => setNotas(l.notas), [l.notas])
  const n = dias(l.fin_plazo)
  const urge = n !== null && n >= 0 && n <= 7
  return (
    <div className="rounded-lg border bg-card">
      <button type="button" aria-expanded={abierta} onClick={onAbrir} className="flex w-full flex-wrap items-start justify-between gap-3 p-4 text-left">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="font-semibold">
            {l.objeto || "Sin objeto"} <span className="ml-1 rounded-full bg-muted px-2 py-0.5 align-middle text-xs font-medium">{ESTADOS[l.estado]}</span>
            {l.modalidad && <span className="ml-1 rounded-full bg-muted px-2 py-0.5 align-middle text-xs font-medium">{MODALIDADES[l.modalidad]}</span>}
            {l.situacion === "PRE" && <span className="ml-1 rounded-full bg-orange-100 px-2 py-0.5 align-middle text-xs font-medium text-orange-800">Anuncio previo</span>}
            {l.situacion && CERRADAS[l.situacion] && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 align-middle text-xs font-medium text-red-800">{CERRADAS[l.situacion]}</span>}
          </h3>
          <div className="text-sm text-muted-foreground">{[l.organismo, l.provincia, l.expediente && `Exp. ${l.expediente}`].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="text-sm sm:text-right">
          <div className={`font-bold ${urge ? "text-orange-600" : ""}`}>
            {l.fin_plazo ? `Hasta el ${fd(l.fin_plazo)}${l.hora_fin ? `, ${l.hora_fin}` : ""}${l.sin_confirmar ? " (sin confirmar)" : ""}` : "Plazo sin confirmar"}
          </div>
          <div className="text-muted-foreground">
            {n === null ? "" : n < 0 ? "Plazo terminado" : n === 0 ? "Termina hoy" : n === 1 ? "Queda 1 día" : `Quedan ${n} días`}
            {l.importe !== null && `${n === null ? "" : " · "}${euros(l.importe)} sin IVA`}
          </div>
        </div>
      </button>
      {abierta && (
        <div className="space-y-4 border-t p-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="bg-orange-500 text-white hover:bg-orange-600" onClick={onDocumentos}>
              <FileText className="mr-2 h-4 w-4" />
              Preparar documentos
            </Button>
            <BotonPdf texto="Leer otro pliego (PDF)" ocupado={leyendo} onFile={onPliego} />
            {l.fuente && (
              <Button asChild variant="outline">
                <a href={l.fuente} target="_blank" rel="noopener noreferrer">
                  {l.sin_confirmar ? "Ver ficha (web no oficial)" : "Ver anuncio oficial"}
                </a>
              </Button>
            )}
          </div>
          {l.sin_confirmar && <p className="text-sm text-orange-800">Datos de una web que no es la oficial. Comprueba el plazo y los pliegos en la plataforma del organismo antes de presentar oferta.</p>}
          {l.duracion && (
            <p className="text-sm">
              <strong>Duración:</strong> {l.duracion}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {APARTADOS.map(([k, nombre]) => (
              <section key={k} className={k === "necesidades" ? "md:col-span-2" : ""}>
                <h4 className="mb-1 text-sm font-semibold">{nombre}</h4>
                {l.resumen[k].length ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {l.resumen[k].map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm italic text-muted-foreground">No consta en lo leído hasta ahora</p>
                )}
              </section>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3 border-t pt-4">
            <label className="text-sm">
              Estado
              <select className="mt-1 block h-10 rounded-md border bg-background px-3" value={l.estado} onChange={(e) => onSeguir({ estado: e.target.value as Estado, notas })}>
                {Object.entries(ESTADOS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 flex-1 basis-64 text-sm">
              Notas
              <Input className="mt-1" value={notas} onChange={(e) => setNotas(e.target.value)} />
            </label>
            <Button type="button" variant="outline" disabled={notas === l.notas} onClick={() => onSeguir({ notas })}>
              Guardar notas
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function FormEmpresa({ datos, error, onGuardado }: { datos: DatosEmpresa; error: string; onGuardado: (d: DatosEmpresa) => void }) {
  const [d, setD] = useState(datos)
  const [estado, setEstado] = useState("")
  const [guardando, setGuardando] = useState(false)
  useEffect(() => setD(datos), [datos])
  if (error) return <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>
  const guardar = async () => {
    setGuardando(true)
    const r = await guardarEmpresaLicitaciones(d)
    setGuardando(false)
    setEstado(r.success ? "Datos guardados." : r.error || "No se pudieron guardar")
    if (r.success) onGuardado(d)
  }
  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault()
        guardar()
      }}
    >
      <p className="text-sm text-muted-foreground">Rellénalos una vez y se pondrán solos en todos los documentos. Lo que dejes vacío saldrá marcado como pendiente.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {CAMPOS_EMPRESA.map(([k, nombre]) => (
          <label key={k} className="text-sm">
            {nombre}
            <Input className="mt-1" autoComplete="off" value={d[k] || ""} onChange={(e) => setD({ ...d, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" className="bg-orange-500 text-white hover:bg-orange-600" disabled={guardando}>
          Guardar datos
        </Button>
        <span role="status" className="text-sm">
          {estado}
        </span>
      </div>
    </form>
  )
}

function Documentos({ l, empresa, errorEmpresa, onCerrar }: { l: Fila; empresa: DatosEmpresa; errorEmpresa: string; onCerrar: () => void }) {
  const [titulo, setTitulo] = useState<string>(PLANTILLAS[0].nombre)
  const [texto, setTexto] = useState(() => rellenar(PLANTILLAS[0].texto, empresa, l))
  const [leyendo, setLeyendo] = useState(false)
  const [error, setError] = useState("")
  const faltan = pendientes(texto)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar()
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [onCerrar])

  const poner = (nombre: string, plantilla: string) => {
    setTitulo(nombre)
    setTexto(rellenar(plantilla, empresa, l))
    setError("")
  }
  const leerAnexo = async (f: File) => {
    setLeyendo(true)
    setError("")
    const r = await leerPdf(f, "anexo")
    setLeyendo(false)
    if (!r.success) return setError(r.error || "No se pudo leer el anexo")
    poner(r.titulo, r.texto)
  }
  const descargar = () => {
    const url = URL.createObjectURL(new Blob(["\ufeff", aWord(texto)], { type: "application/msword" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `${titulo} ${l.expediente}`.replace(/[^\p{L}\p{N} ._-]+/gu, "-").trim() + ".doc"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3">
      <div role="dialog" aria-modal="true" aria-label="Preparar documentos" className="max-h-[92vh] w-full max-w-4xl space-y-3 overflow-auto rounded-xl bg-background p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">Preparar documentos</h2>
            <p className="text-sm text-muted-foreground">{l.objeto}</p>
          </div>
          <Button type="button" variant="outline" onClick={onCerrar}>
            Cerrar
          </Button>
        </div>
        <p className="text-sm">
          Si el pliego trae su propio modelo, úsalo: súbelo con «Rellenar un anexo del pliego». Los demás son borradores generales. Revisa todo antes de firmar.
        </p>
        {errorEmpresa && <p className="text-sm text-red-700">{errorEmpresa}. Los documentos saldrán con esos huecos sin rellenar.</p>}
        <div className="flex flex-wrap gap-2">
          {PLANTILLAS.map((p) => (
            <Button key={p.id} type="button" variant={titulo === p.nombre ? "default" : "outline"} onClick={() => poner(p.nombre, p.texto)}>
              {p.nombre}
            </Button>
          ))}
          <BotonPdf texto="Rellenar un anexo del pliego (PDF)" ocupado={leyendo} onFile={leerAnexo} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <textarea
          aria-label={titulo}
          className="min-h-[45vh] w-full rounded-md border bg-background px-3 py-2 text-sm leading-relaxed"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" className="bg-orange-500 text-white hover:bg-orange-600" onClick={descargar}>
            Descargar en Word
          </Button>
          <span className="text-sm text-muted-foreground">
            {faltan === 0 ? "No quedan huecos marcados." : faltan === 1 ? "Queda 1 hueco por completar." : `Quedan ${faltan} huecos por completar.`}
          </span>
        </div>
      </div>
    </div>
  )
}

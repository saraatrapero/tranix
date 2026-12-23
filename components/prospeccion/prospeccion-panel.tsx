"use client"

import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2 } from "lucide-react"
import eventosData from "@/data/prospeccion/eventos.json"
import organizacionesData from "@/data/prospeccion/organizaciones.json"
import {
  getContactosProspeccion,
  marcarContactados,
  desmarcarContactado,
  getPlantillaProspeccion,
  guardarPlantillaProspeccion,
} from "@/app/actions/prospeccion-actions"

type Evento = (typeof eventosData)[number]
type Org = (typeof organizacionesData)[number]
type Tipo = "evento" | "organizacion"

const DEF = {
  asunto: "Alquiler de aseos, casetas y vallas para {evento}",
  cuerpo:
    "Buenos días:\n\nSomos Tranix, empresa de alquiler de casetas y módulos prefabricados, contenedores, aseos portátiles y vallas para obras y eventos.\n\nHemos visto que organizan {evento} ({fecha}, {lugar}) y nos gustaría ofrecerles el material que necesiten: aseos portátiles, vallado, casetas de organización o guardarropa y contenedores, con transporte, montaje y retirada.\n\nSi les interesa, les preparamos un presupuesto sin compromiso.\n\nUn saludo,\nSara\nTranix\n\nSi no desean recibir más correos de Tranix, respondan a este mensaje y no volveremos a escribirles.",
}
const MAD =
  /madrid|getafe|alcobendas|tres cantos|guadalajara|azuqueca|toledo|alcal|legan|m[oó]stoles|sebasti[aá]n de los reyes|cercedilla|navacerrada|alalpardo|guadalix|guadarrama|villaverde|pozuelo|las rozas|majadahonda|arganda|aranda/i

const hoy = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}
const pd = (s?: string) => {
  if (!s) return null
  const [y, m, d] = s.split("-").map(Number)
  return y ? new Date(y, (m || 1) - 1, d || 1) : null
}
const fd = (s?: string) => pd(s)?.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }) || ""
const dias = (s?: string) => {
  const d = pd(s)
  return d ? Math.round((d.getTime() - hoy().getTime()) / 864e5) : null
}
const primerCorreo = (e?: string) => (String(e || "").match(/[^\s;,()]+@[^\s;,()]+\.[a-z]{2,}/i) || [""])[0]
const urlSegura = (u?: string) => (/^https:\/\//.test(u || "") ? u : "")
const rellenar = (s: string, r: Record<string, string>) => s.replace(/\{(nombre|evento|fecha|lugar)\}/g, (_, k) => r[k] || "")
const clave = (t: Tipo, id: string) => `${t}:${id}`

export function ProspeccionPanel() {
  const [tab, setTab] = useState<Tipo>("evento")
  const [q, setQ] = useState("")
  const [soloMadrid, setSoloMadrid] = useState(false)
  const [soloCorreo, setSoloCorreo] = useState(false)
  const [sinContactar, setSinContactar] = useState(false)
  const [contactos, setContactos] = useState<Map<string, string>>(new Map())
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [error, setError] = useState("")
  const [cargando, setCargando] = useState(true)
  const [plantilla, setPlantilla] = useState(DEF)
  const [abierto, setAbierto] = useState(false)
  const [asunto, setAsunto] = useState("")
  const [cuerpo, setCuerpo] = useState("")
  const [aviso, setAviso] = useState("")
  const [guardando, setGuardando] = useState(false)

  const cargar = async () => {
    const [c, p] = await Promise.all([getContactosProspeccion(), getPlantillaProspeccion()])
    setContactos(new Map((c.data || []).map((x: any) => [clave(x.tipo, x.ref_id), x.contactado])))
    setError(c.success ? "" : c.error || "")
    if (p.data?.asunto || p.data?.cuerpo) setPlantilla({ asunto: p.data.asunto || DEF.asunto, cuerpo: p.data.cuerpo || DEF.cuerpo })
    setCargando(false)
  }
  useEffect(() => {
    cargar()
  }, [])

  const eventos = useMemo(
    () =>
      (eventosData as Evento[])
        .filter((e) => {
          const n = dias(e.fecha)
          return n === null || n >= -1 || (e.fecha_fin && (dias(e.fecha_fin) ?? -99) >= -1)
        })
        .sort((a, b) => (a.fecha || "9").localeCompare(b.fecha || "9")),
    [],
  )
  const orgs = useMemo(() => [...(organizacionesData as Org[])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")), [])

  const filtrar = <T extends Record<string, any>>(lista: T[], t: Tipo) => {
    const texto = q.trim().toLowerCase()
    return lista.filter((x) => {
      const todo = [x.evento, x.nombre, x.organizador, x.lugar, x.zona, x.tipo, x.eventos, x.necesita].join(" ").toLowerCase()
      if (texto && !todo.includes(texto)) return false
      if (soloMadrid && !MAD.test([x.lugar, x.zona].join(" "))) return false
      if (soloCorreo && !primerCorreo(x.email)) return false
      if (sinContactar && contactos.has(clave(t, x.id))) return false
      return true
    })
  }
  const listaEv = filtrar(eventos, "evento")
  const listaOr = filtrar(orgs, "organizacion")
  const proximos = eventos.filter((e) => {
    const n = dias(e.fecha)
    return n !== null && n >= 0 && n <= 35 && !contactos.has(clave("evento", e.id))
  })

  const alternar = (k: string) =>
    setSel((s) => {
      const n = new Set(s)
      n.has(k) ? n.delete(k) : n.add(k)
      return n
    })

  const elegidos = [...sel]
    .map((k) => {
      const [t, id] = k.split(":") as [Tipo, string]
      if (t === "evento") {
        const e = eventos.find((x) => x.id === id)
        return e && { tipo: t, ref_id: id, nombre: e.organizador || e.evento, evento: e.evento, fecha: fd(e.fecha), lugar: e.lugar || "", email: primerCorreo(e.email) }
      }
      const o = orgs.find((x) => x.id === id)
      return o && { tipo: t, ref_id: id, nombre: o.nombre, evento: "sus eventos", fecha: "próximas fechas", lugar: o.zona || "", email: primerCorreo(o.email) }
    })
    .filter(Boolean) as { tipo: Tipo; ref_id: string; nombre: string; evento: string; fecha: string; lugar: string; email: string }[]

  const abrirCorreo = () => {
    setAsunto(plantilla.asunto)
    setCuerpo(plantilla.cuerpo)
    setAviso("")
    setAbierto(true)
  }
  const guardarPlantilla = async () => {
    setGuardando(true)
    const r = await guardarPlantillaProspeccion(asunto, cuerpo)
    setGuardando(false)
    if (r.success) setPlantilla({ asunto, cuerpo })
    setAviso(r.success ? "Plantilla guardada." : r.error || "No se pudo guardar la plantilla.")
  }
  const copiar = async () => {
    const s = [...new Set(elegidos.map((r) => r.email).filter(Boolean))].join("; ")
    try {
      await navigator.clipboard.writeText(s)
      setAviso("Direcciones copiadas: " + s)
    } catch {
      setAviso("Copia estas direcciones: " + s)
    }
  }
  const marcar = async () => {
    setGuardando(true)
    const r = await marcarContactados(elegidos.map(({ tipo, ref_id }) => ({ tipo, ref_id })))
    setGuardando(false)
    if (!r.success) return setAviso(r.error || "No se pudo marcar.")
    setSel(new Set())
    setAbierto(false)
    await cargar()
  }
  const desmarcar = async (t: Tipo, id: string) => {
    const r = await desmarcarContactado(t, id)
    if (!r.success) return setError(r.error || "No se pudo desmarcar")
    await cargar()
  }

  const Contacto = ({ x }: { x: any }) => {
    const web = urlSegura(x.web)
    const fuente = urlSegura(x.fuente)
    return (
      <div className="text-sm mt-1">
        {primerCorreo(x.email) ? x.email : <span className="italic text-muted-foreground">Sin correo publicado</span>}
        {x.telefono ? ` · ${x.telefono}` : ""}
        {x.persona ? ` · ${x.persona}${x.cargo ? ` (${x.cargo})` : ""}` : ""}
        {web && (
          <>
            {" · "}
            <a href={web} target="_blank" rel="noopener noreferrer" className="underline">
              web
            </a>
          </>
        )}
        {fuente && (
          <>
            {" · "}
            <a href={fuente} target="_blank" rel="noopener noreferrer" className="underline">
              fuente
            </a>
          </>
        )}
      </div>
    )
  }

  const Marca = ({ t, id }: { t: Tipo; id: string }) => {
    const c = contactos.get(clave(t, id))
    if (!c) return null
    return (
      <button
        type="button"
        onClick={() => desmarcar(t, id)}
        title="Quitar la marca de contactado"
        className="ml-2 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 align-middle"
      >
        Contactado {fd(c)} ✕
      </button>
    )
  }

  return (
    <div className="space-y-4 pb-24">
      {proximos.length > 0 && (
        <div className="rounded-lg bg-orange-500 px-4 py-3 font-medium text-white">
          {proximos.length} {proximos.length === 1 ? "evento es" : "eventos son"} dentro de menos de un mes y sin contactar:{" "}
          {proximos.map((e) => `${e.evento} (${fd(e.fecha)})`).join(" · ")}
        </div>
      )}
      {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border bg-card p-1">
          {(["evento", "organizacion"] as Tipo[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-4 py-2 text-sm font-medium ${tab === t ? "bg-foreground text-background" : ""}`}
            >
              {t === "evento" ? `Eventos (${eventos.length})` : `Organizadores (${orgs.length})`}
            </button>
          ))}
        </div>
        <Input className="max-w-sm" placeholder="Buscar por nombre, lugar o tipo" value={q} onChange={(e) => setQ(e.target.value)} />
        {[
          ["Solo Madrid y alrededores", soloMadrid, setSoloMadrid],
          ["Solo con correo", soloCorreo, setSoloCorreo],
          ["Sin contactar", sinContactar, setSinContactar],
        ].map(([txt, val, set]: any) => (
          <label key={txt} className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" className="h-4 w-4 accent-orange-500" checked={val} onChange={(e) => set(e.target.checked)} />
            {txt}
          </label>
        ))}
      </div>

      {cargando ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{tab === "evento" ? `${listaEv.length} eventos` : `${listaOr.length} organizadores`}</p>
          {tab === "evento" &&
            listaEv.map((e) => {
              const k = clave("evento", e.id)
              const n = dias(e.fecha)
              const pronto = n !== null && n >= 0 && n <= 35
              return (
                <div key={k} className={`grid grid-cols-[28px_1fr_auto] gap-3 rounded-lg border bg-card p-4 ${sel.has(k) ? "border-orange-500 ring-1 ring-orange-500" : ""}`}>
                  <input type="checkbox" className="mt-1 h-5 w-5 accent-orange-500" checked={sel.has(k)} onChange={() => alternar(k)} aria-label={`Seleccionar ${e.evento}`} />
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {e.evento}
                      {pronto && <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700 align-middle">Menos de un mes</span>}
                      <Marca t="evento" id={e.id} />
                    </h3>
                    <div className="text-sm text-muted-foreground">
                      {e.lugar}
                      {e.organizador ? ` · ${e.organizador}` : ""}
                    </div>
                    {e.necesita && <div className="text-sm mt-1">Necesitaría: {e.necesita}</div>}
                    <Contacto x={e} />
                  </div>
                  <div className="text-right whitespace-nowrap">
                    <div className={`text-lg font-bold ${pronto ? "text-orange-600" : ""}`}>{fd(e.fecha) || "Sin fecha"}</div>
                    <div className="text-xs text-muted-foreground">
                      {e.fecha_fin ? `hasta ${fd(e.fecha_fin)} · ` : ""}
                      {n === null ? "" : n < 0 ? "en curso" : n === 0 ? "hoy" : `faltan ${n} días`}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">{"★".repeat(Math.max(0, Math.min(5, Number(e.puntuacion) || 0)))}</div>
                  </div>
                </div>
              )
            })}
          {tab === "organizacion" &&
            listaOr.map((o) => {
              const k = clave("organizacion", o.id)
              return (
                <div key={k} className={`grid grid-cols-[28px_1fr] gap-3 rounded-lg border bg-card p-4 ${sel.has(k) ? "border-orange-500 ring-1 ring-orange-500" : ""}`}>
                  <input type="checkbox" className="mt-1 h-5 w-5 accent-orange-500" checked={sel.has(k)} onChange={() => alternar(k)} aria-label={`Seleccionar ${o.nombre}`} />
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {o.nombre}
                      <Marca t="organizacion" id={o.id} />
                    </h3>
                    <div className="text-sm text-muted-foreground">
                      {o.tipo}
                      {o.zona ? ` · ${o.zona}` : ""}
                    </div>
                    {o.eventos && <div className="text-sm mt-1">{o.eventos}</div>}
                    <Contacto x={o} />
                  </div>
                </div>
              )
            })}
          {(tab === "evento" ? listaEv : listaOr).length === 0 && (
            <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">No hay resultados con estos filtros.</div>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Los contactos son corporativos y vienen de las webs de cada organizador (enlace en «fuente»). Antes de enviar ofertas comerciales por correo, comprueba
        que cumples la LSSI y el RGPD; la plantilla incluye una línea para darse de baja.
      </p>

      {sel.size > 0 && !abierto && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-center gap-3 bg-foreground px-4 py-3 text-background">
          <span>
            {sel.size} {sel.size === 1 ? "seleccionado" : "seleccionados"}
          </span>
          <Button variant="outline" className="bg-transparent text-background" onClick={() => setSel(new Set())}>
            Quitar selección
          </Button>
          <Button className="bg-orange-500 hover:bg-orange-600 text-white" onClick={abrirCorreo}>
            Preparar correo
          </Button>
        </div>
      )}

      {abierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={() => setAbierto(false)}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-auto rounded-xl bg-background p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-2xl font-bold">Preparar correo</h2>
            <p className="text-sm text-muted-foreground">
              Escribe {"{nombre}"}, {"{evento}"}, {"{fecha}"} o {"{lugar}"} y se rellenan en cada correo. Cada enlace abre tu programa de correo con el mensaje
              listo; nada se envía desde aquí.
            </p>
            <label className="mt-4 block text-sm text-muted-foreground">Asunto</label>
            <Input value={asunto} onChange={(e) => setAsunto(e.target.value)} />
            <label className="mt-3 block text-sm text-muted-foreground">Mensaje</label>
            <textarea className="min-h-[220px] w-full rounded-md border bg-background px-3 py-2 text-sm" value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" onClick={guardarPlantilla} disabled={guardando}>
                Guardar plantilla
              </Button>
              <Button variant="outline" onClick={copiar}>
                Copiar todas las direcciones
              </Button>
            </div>
            <div className="mt-4 text-sm text-muted-foreground">Destinatarios</div>
            <div className="mt-2 grid max-h-64 gap-2 overflow-auto">
              {elegidos.map((r) => (
                <div key={r.tipo + r.ref_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <span>
                    {r.nombre}
                    {r.email ? ` · ${r.email}` : ""}
                  </span>
                  {r.email ? (
                    <a
                      className="font-semibold text-orange-600"
                      href={`mailto:${r.email}?subject=${encodeURIComponent(rellenar(asunto, r))}&body=${encodeURIComponent(rellenar(cuerpo, r))}`}
                    >
                      Abrir correo
                    </a>
                  ) : (
                    <span className="italic text-muted-foreground">sin correo</span>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button className="bg-orange-500 hover:bg-orange-600 text-white" onClick={marcar} disabled={guardando}>
                {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Marcar como contactados
              </Button>
              <Button variant="outline" onClick={() => setAbierto(false)}>
                Cerrar
              </Button>
            </div>
            {aviso && <p className="mt-2 text-sm text-muted-foreground">{aviso}</p>}
          </div>
        </div>
      )}
    </div>
  )
}

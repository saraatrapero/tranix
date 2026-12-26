import { beforeEach, describe, expect, it, vi } from "vitest"
import { FUENTES, leerPagina, modalidad, urlOficial } from "@/lib/licitaciones-oficiales"

const tablas: Record<string, Map<string, any>> = {}
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: (t: string) => {
      const m = (tablas[t] ??= new Map())
      const clave = t === "licitaciones" ? "id" : "fuente"
      return {
        select: () => Object.assign(Promise.resolve({ data: [...m.values()], error: null }), {
          in: async (_: string, ids: string[]) => ({ data: ids.flatMap((i) => m.get(i) ?? []), error: null }),
        }),
        upsert: async (x: any) => {
          for (const f of [x].flat()) m.set(f[clave], { ...m.get(f[clave]), ...structuredClone(f) })
          return { error: null }
        },
      }
    },
  }),
}))
import { buscarLicitaciones } from "@/lib/licitaciones-sync"

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString()
const entrada = (n: number, objeto: string, o: any = {}) => `<entry>
<id>https://contrataciondelestado.es/sindicacion/licitacionesPerfilContratante/${n}</id>
<link href="https://contrataciondelestado.es/wps/poc?uri=deeplink:detalle_licitacion&amp;idEvl=a%3D%3D"/>
<summary type="text">Id licitación: x</summary><title>${objeto}</title><updated>${o.updated ?? dia(-1)}</updated>
<cac-place-ext:ContractFolderStatus><cbc:ContractFolderID>12/2027</cbc:ContractFolderID>
<cbc-place-ext:ContractFolderStatusCode languageID="es" listURI="x">${o.estado ?? "PUB"}</cbc-place-ext:ContractFolderStatusCode>
<cac-place-ext:LocatedContractingParty><cac:Party><cac:PartyName><cbc:Name>Ayuntamiento de Móstoles</cbc:Name></cac:PartyName></cac:Party></cac-place-ext:LocatedContractingParty>
<cac:ProcurementProject><cbc:Name>${objeto}</cbc:Name><cbc:TypeCode listURI="x">1</cbc:TypeCode>
<cac:BudgetAmount><cbc:TotalAmount currencyID="EUR">121</cbc:TotalAmount><cbc:TaxExclusiveAmount currencyID="EUR">100.5</cbc:TaxExclusiveAmount></cac:BudgetAmount>
<cac:RequiredCommodityClassification><cbc:ItemClassificationCode listURI="x">44411000</cbc:ItemClassificationCode></cac:RequiredCommodityClassification>
<cac:RealizedLocation><cbc:CountrySubentity>Madrid</cbc:CountrySubentity></cac:RealizedLocation>
<cac:PlannedPeriod><cbc:DurationMeasure unitCode="MON">12</cbc:DurationMeasure></cac:PlannedPeriod></cac:ProcurementProject>
<cac:ProcurementProjectLot><cbc:ID>1</cbc:ID><cac:ProcurementProject><cbc:Name>${o.lote ?? "Lote uno"}</cbc:Name></cac:ProcurementProject></cac:ProcurementProjectLot>
<cac:TenderingProcess><cac:DocumentAvailabilityPeriod><cbc:EndDate>2020-01-01</cbc:EndDate></cac:DocumentAvailabilityPeriod>
<cac:TenderSubmissionDeadlinePeriod><cbc:EndDate>${(o.fin ?? dia(20)).slice(0, 10)}</cbc:EndDate><cbc:EndTime>14:09:00</cbc:EndTime></cac:TenderSubmissionDeadlinePeriod></cac:TenderingProcess>
</cac-place-ext:ContractFolderStatus></entry>`
const feed = (entradas: string[], siguiente = "", extra = "") =>
  `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><link href="x" rel="self"/>${siguiente && `<link href="${siguiente}" rel="next"/>`}${extra}${entradas.join("")}</feed>`

it("lee los campos de un anuncio, sin confundir el plazo de ofertas con el de documentación", () => {
  const [a] = leerPagina(feed([entrada(7, "Alquiler de aseos &amp; vallas", { fin: "2027-01-15" })]), "placsp").anuncios
  expect(a).toMatchObject({
    id: "placsp-7", objeto: "Alquiler de aseos & vallas", organismo: "Ayuntamiento de Móstoles", expediente: "12/2027", situacion: "PUB", tipo: "1",
    importe: 100.5, provincia: "Madrid", duracion: "12 meses", fin_plazo: "2027-01-15", hora_fin: "14:09", lotes: ["Lote uno"], cpv: ["44411000"],
    fuente: "https://contrataciondelestado.es/wps/poc?uri=deeplink:detalle_licitacion&idEvl=a%3D%3D",
  })
})
it("una página de error no se toma por un fichero vacío", () => {
  expect(() => leerPagina("<html>Mantenimiento</html>", "placsp")).toThrow()
})
it("solo sigue enlaces oficiales", () => {
  expect(FUENTES.every((f) => urlOficial(f.url))).toBe(true)
  for (const u of ["http://contrataciondelestado.es/sindicacion/x", "https://contrataciondelestado.es.malo.com/sindicacion/x", "x"]) expect(urlOficial(u)).toBe(false)
})

describe("filtro", () => {
  const m = (objeto: string, tipo = "1", cpv: string[] = [], lotes: string[] = []) => modalidad({ objeto, tipo, cpv, lotes })
  it.each([
    // Anuncios reales
    ["Suministro de módulos prefabricados con montaje y desmontaje para dispositivos sanitarios de los planes Romero y Cerro 2027", "compra"],
    ["Suministro en régimen de arrendamiento de módulo prefabricado para oficina y despacho en el Parque Medioambiental de la Selva", "alquiler"],
    ["Suministro e instalación de casetas de salvamento", "compra"],
    ["Suministro, en régimen de alquiler, de aseos portátiles para diferentes eventos", "alquiler"],
    ["Alquiler, limpieza, transporte y mantenimiento de cabinas sanitarias (W.C.,s químicos portátiles)", "alquiler"],
    ["Suministro en régimen de alquiler de 5 contenedores de 40´", "alquiler"],
    ["Suministro de vallas extensibles para la lonja del Cuartel General", "compra"],
    ["Alquiler de contenedores de vida y ablución para la Base El Goloso", "alquiler"],
    // Otras lenguas
    ["Lloguer de carpes, escenaris i lavabos portàtils per a la festa major", "alquiler"],
    ["Aluguer de valados e escenarios para as festas", "alquiler"],
    ["Karpen eta eszenatokien alokairua", "alquiler"],
  ])("entra: %s", (o, esperado) => expect(m(o)).toBe(esperado))
  it("entra la infraestructura de fiestas como servicio, y lo que solo se ve en un lote o en el CPV", () => {
    expect(m("Dotación de infraestructura para las fiestas del distrito, año 2027", "2")).toBe("servicio")
    expect(m("Material para festejos", "1", [], ["Lote 2: alquiler de escenarios"])).toBe("alquiler")
    expect(m("Aulas provisionales", "1", ["44211000"])).toBe("compra")
  })
  it.each([
    ["Suministro de contenedores para la recogida de residuos urbanos", "1"],
    ["Suministro de material de fontanería y aparatos sanitarios", "1"],
    ["Servicio de mantenimiento y gestión integral de equipos sanitarios", "2"],
    ["Explotación de vallas publicitarias", "2"],
    ["Obras de reposición de vallado perimetral", "3"],
    ["Arrendamiento de equipos de iluminación y sonido para fiestas", "1"],
    ["Estudio de escenarios climáticos", "2"],
    ["Seguro de accidentes de trabajo", "2"],
  ])("no entra: %s", (o, t) => expect(m(o, t)).toBeNull())
})

describe("buscarLicitaciones", () => {
  let paginas: Record<string, string>
  const [A, B] = FUENTES.map((f) => f.url)
  const P2 = "https://contrataciondelestado.es/sindicacion/sindicacion_643/pagina_2.atom"
  const lic = () => tablas.licitaciones
  beforeEach(() => {
    for (const k of Object.keys(tablas)) delete tablas[k]
    paginas = { [B]: feed([]) }
    vi.stubGlobal("fetch", async (u: string) => new Response(paginas[u] ?? "", { status: paginas[u] ? 200 : 404 }))
  })

  it("recorre las páginas y lo antiguo no pisa lo nuevo ni reabre una anulada", async () => {
    paginas[A] = feed([entrada(1, "Alquiler de carpas", { fin: "2099-02-02" }), entrada(2, "Alquiler de vallas", { estado: "ANUL" }), entrada(3, "Papel")], P2)
    paginas[P2] = feed([
      entrada(1, "Alquiler de carpas", { fin: "2099-01-01", updated: dia(-70) }),
      entrada(2, "Alquiler de vallas", { updated: dia(-70) }),
      entrada(4, "Alquiler de aseos portátiles", { fin: dia(-3), updated: dia(-70) }),
    ])
    const r = await buscarLicitaciones(5000)
    expect(r).toMatchObject({ terminado: true, nuevas: 1, errores: [] })
    expect([...lic().keys()]).toEqual(["placsp-1", "placsp-2"])
    expect(lic().get("placsp-1").datos).toMatchObject({ fin_plazo: "2099-02-02", modalidad: "alquiler" })
    expect(lic().get("placsp-2").datos.situacion).toBe("ANUL")
  })

  it("una prórroga actualiza el plazo y conserva estado, notas y pliego leído", async () => {
    paginas[A] = feed([entrada(1, "Alquiler de carpas", { fin: "2099-01-01", updated: dia(-2) })])
    await buscarLicitaciones(5000)
    const f = lic().get("placsp-1")
    f.estado = "interesa"
    f.notas = "Llamar"
    f.datos.resumen.mejoras = ["10 puntos (pág. 4)"]
    paginas[A] = feed([entrada(1, "Alquiler de carpas", { fin: "2099-03-03" })])
    expect((await buscarLicitaciones(5000)).nuevas).toBe(0)
    expect(lic().get("placsp-1")).toMatchObject({ estado: "interesa", notas: "Llamar", datos: { fin_plazo: "2099-03-03", resumen: { mejoras: ["10 puntos (pág. 4)"] } } })
  })

  it("si falla una página lo dice, no da por revisado lo que falta y luego lo recupera", async () => {
    paginas[A] = feed([entrada(1, "Alquiler de carpas")], P2)
    const r = await buscarLicitaciones(5000)
    expect(r.terminado).toBe(false)
    expect(r.errores[0]).toContain("404")
    expect(tablas.licitaciones_busqueda.get("placsp").hasta < dia(-29)).toBe(true)
    paginas[P2] = feed([entrada(5, "Alquiler de escenarios", { updated: dia(-3) })])
    expect(await buscarLicitaciones(5000)).toMatchObject({ terminado: true, nuevas: 1 })
    expect(lic().size).toBe(2)
  })

  it("un corte por tiempo se cuenta como fallo de la Plataforma y no impide leer la otra fuente", async () => {
    vi.stubGlobal("fetch", async (u: string) => {
      if (u === A) throw new DOMException("t", "TimeoutError")
      return new Response(feed([entrada(9, "Alquiler de carpas")]))
    })
    const r = await buscarLicitaciones(5000)
    expect(r).toMatchObject({ terminado: false, nuevas: 1 })
    expect(r.errores).toEqual(["Plataforma del Estado: la Plataforma no ha respondido a tiempo"])
  })

  it("marca como anulada la que retira la Plataforma", async () => {
    paginas[A] = feed([entrada(1, "Alquiler de carpas", { updated: dia(-2) })])
    await buscarLicitaciones(5000)
    paginas[A] = feed([entrada(3, "Papel")], "", `<at:deleted-entry ref="https://x/1" when="${dia(-1)}"/>`)
    await buscarLicitaciones(5000)
    expect(lic().get("placsp-1").datos.situacion).toBe("ANUL")
  })
})

it("si una descarga se corta a medias, dice cuánto llegó y conserva el punto por el que iba", async () => {
  for (const k of Object.keys(tablas)) delete tablas[k]
  vi.stubGlobal("fetch", async () => {
    let n = 0
    return new Response(new ReadableStream({ pull: (c) => (n++ ? c.error(Object.assign(new Error("x"), { code: "ECONNRESET" })) : c.enqueue(new Uint8Array(2 * 1048576))) }))
  })
  const r = await buscarLicitaciones(5000)
  expect(r).toMatchObject({ terminado: false, ficheros: 0 })
  expect(r.errores).toContain("Plataforma del Estado: se ha cortado la descarga (2 MB recibidos) [ECONNRESET]")
})

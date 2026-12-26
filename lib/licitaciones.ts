/** Licitaciones: tipos, limpieza de datos y relleno de documentos. Sin red ni base de datos. */

export const APARTADOS = [
  ["necesidades", "Necesidades"],
  ["mejoras", "Mejoras que puntúan"],
  ["penalizaciones", "Penalizaciones"],
  ["criterios", "Criterios de adjudicación"],
  ["solvencia", "Solvencia y requisitos"],
  ["garantias", "Garantías y seguros"],
  ["documentacion", "Documentación a presentar"],
] as const

export type Apartado = (typeof APARTADOS)[number][0]
export type Resumen = Record<Apartado, string[]>

export const EPIGRAFES = [
  "Sanitarios y aseos portátiles",
  "Camerinos",
  "Casetas y módulos",
  "Vallas y vallado",
  "Contenedores",
  "Carpas",
  "Escenarios, tarimas y gradas",
  "Infraestructura para eventos",
] as const
export type Epigrafe = (typeof EPIGRAFES)[number]

export interface Licitacion {
  id: string
  objeto: string
  organismo: string
  provincia: string
  expediente: string
  /** Presupuesto base sin IVA, en euros */
  importe: number | null
  /** AAAA-MM-DD */
  fin_plazo: string
  hora_fin: string
  duracion: string
  fuente: string
  /** AAAA-MM-DD */
  alta: string
  resumen: Resumen
  /** Solo en las que llegan de la Plataforma: código oficial (PRE, PUB, EV, ADJ, RES, ANUL) */
  situacion?: string
  modalidad?: string
  /** Fecha y hora ISO del último cambio oficial */
  actualizado?: string
  /** Tipos de material; si falta, se deduce del objeto */
  epigrafes?: Epigrafe[]
  /** Datos tomados de una web que no es la oficial */
  sin_confirmar?: boolean
  /** Lo contestado en «Presentarse» que solo vale para esta licitación (precio, mejoras…) */
  respuestas?: Record<string, string>
}

export const ESTADOS = {
  nueva: "Nueva",
  interesa: "Me interesa",
  preparando: "Preparando oferta",
  presentada: "Presentada",
  ganada: "Ganada",
  perdida: "Perdida",
  descartada: "Descartada",
} as const
export type Estado = keyof typeof ESTADOS

const txt = (v: unknown, max = 1000) => (v == null || typeof v === "object" ? "" : String(v).trim().slice(0, max))
const fecha = (v: unknown) => {
  const s = txt(v)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : ""
}
function importe(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number.NaN
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

/** Convierte lo que venga (IA, fichero o base de datos) en una licitación válida; lo que falte queda vacío. */
export function normalizarLicitacion(r: any): Licitacion {
  const resumen = {} as Resumen
  for (const [k] of APARTADOS) {
    const lista = r?.resumen?.[k]
    resumen[k] = Array.isArray(lista) ? lista.map((x) => txt(x)).filter(Boolean).slice(0, 60) : []
  }
  const fuente = txt(r?.fuente, 2000)
  const respuestas = Object.entries(r?.respuestas && typeof r.respuestas === "object" ? r.respuestas : {})
    .filter(([k, v]) => k.startsWith("o:") && k.length < 80 && txt(v))
    .slice(0, 20)
    .map(([k, v]) => [k, txt(v, 3000)])
  const epigrafes = EPIGRAFES.filter((e) => Array.isArray(r?.epigrafes) && r.epigrafes.includes(e))
  return {
    id: txt(r?.id, 150),
    objeto: txt(r?.objeto),
    organismo: txt(r?.organismo, 300),
    provincia: txt(r?.provincia, 100),
    expediente: txt(r?.expediente, 150),
    importe: importe(r?.importe),
    fin_plazo: fecha(r?.fin_plazo),
    hora_fin: /^\d{1,2}:\d{2}$/.test(txt(r?.hora_fin)) ? txt(r?.hora_fin) : "",
    duracion: txt(r?.duracion, 300),
    fuente: /^https:\/\//.test(fuente) ? fuente : "",
    alta: fecha(r?.alta),
    resumen,
    ...(/^[A-Z]{2,5}$/.test(txt(r?.situacion)) && { situacion: txt(r.situacion) }),
    ...(["alquiler", "servicio", "compra"].includes(r?.modalidad) && { modalidad: r.modalidad }),
    ...(!Number.isNaN(Date.parse(txt(r?.actualizado))) && { actualizado: txt(r.actualizado) }),
    ...(epigrafes.length && { epigrafes }),
    ...(respuestas.length && { respuestas: Object.fromEntries(respuestas) }),
    ...(r?.sin_confirmar === true && { sin_confirmar: true }),
  }
}

/** Añade a una licitación lo leído en otro documento: completa huecos y suma apartados, sin pisar lo que había. */
export function fusionar(base: Licitacion, nueva: Licitacion): Licitacion {
  const r: any = { ...nueva }
  for (const [k, v] of Object.entries(base)) if (k !== "resumen" && v !== "" && v !== null) r[k] = v
  r.resumen = {}
  for (const [k] of APARTADOS) r.resumen[k] = [...new Set([...base.resumen[k], ...nueva.resumen[k]])]
  return r
}

export function crearId(l: Pick<Licitacion, "expediente" | "organismo" | "objeto">): string {
  return [l.organismo, l.expediente || l.objeto]
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 120)
    .replace(/^-|-$/g, "")
}

/* ---------- Datos comunes de la empresa ---------- */

export const CAMPOS_EMPRESA = [
  ["razon_social", "Razón social"],
  ["nif", "NIF de la sociedad"],
  ["domicilio", "Domicilio social (calle y número)"],
  ["codigo_postal", "Código postal"],
  ["municipio", "Municipio"],
  ["provincia_empresa", "Provincia"],
  ["telefono", "Teléfono"],
  ["email", "Correo de contacto"],
  ["email_notificaciones", "Correo para notificaciones"],
  ["registro_mercantil", "Registro Mercantil (tomo, folio, hoja)"],
  ["rolece", "Nº de inscripción en el ROLECE"],
  ["cnae", "CNAE"],
  ["pyme", "¿Es PYME? (sí / no)"],
  ["representante", "Representante: nombre y apellidos"],
  ["representante_nif", "Representante: DNI/NIE"],
  ["representante_cargo", "Representante: cargo"],
  ["poder", "Escritura de poder (notario, fecha, protocolo)"],
  ["iban", "Cuenta corriente (IBAN)"],
] as const
export type DatosEmpresa = Partial<Record<(typeof CAMPOS_EMPRESA)[number][0], string>>

export function normalizarEmpresa(r: any): DatosEmpresa {
  const d: DatosEmpresa = {}
  for (const [k] of CAMPOS_EMPRESA) {
    const v = txt(r?.[k], 500)
    if (v) d[k] = v
  }
  return d
}

const CAMPOS_LICITACION = [
  ["objeto", "objeto del contrato"],
  ["organismo", "órgano de contratación"],
  ["expediente", "número de expediente"],
  ["fecha", "fecha"],
] as const

/** Marcas que se pueden usar en una plantilla o en un anexo leído. */
export const MARCAS: Record<string, string> = Object.fromEntries([...CAMPOS_EMPRESA, ...CAMPOS_LICITACION])

/** Sustituye {{marca}} por su dato. Lo que no se sabe queda como [COMPLETAR: …], nunca inventado. */
export function rellenar(plantilla: string, empresa: DatosEmpresa, l: Licitacion, hoy = new Date()): string {
  const valores: Record<string, string | undefined> = {
    ...empresa,
    objeto: l.objeto,
    organismo: l.organismo,
    expediente: l.expediente,
    fecha: hoy.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }),
  }
  return plantilla.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => valores[k]?.trim() || `[COMPLETAR: ${MARCAS[k] || k.replace(/_/g, " ")}]`)
}

export const pendientes = (texto: string) => (texto.match(/\[COMPLETAR[^\]]*\]/g) || []).length

const ENCABEZADO = `D./D.ª {{representante}}, con DNI/NIE {{representante_nif}}, en calidad de {{representante_cargo}} de la empresa {{razon_social}}, con NIF {{nif}} y domicilio social en {{domicilio}}, {{codigo_postal}} {{municipio}} ({{provincia_empresa}}), teléfono {{telefono}} y correo electrónico {{email}}, según escritura de poder {{poder}},`

const FIRMA = `En {{municipio}}, a {{fecha}}.


Fdo.: {{representante}}
{{razon_social}}`

export const PLANTILLAS = [
  {
    id: "datos",
    nombre: "Ficha de datos de la empresa",
    texto: `DATOS DEL LICITADOR

Expediente: {{expediente}}
Objeto: {{objeto}}
Órgano de contratación: {{organismo}}

Razón social: {{razon_social}}
NIF: {{nif}}
Domicilio social: {{domicilio}}, {{codigo_postal}} {{municipio}} ({{provincia_empresa}})
Teléfono: {{telefono}}
Correo de contacto: {{email}}
Correo para notificaciones: {{email_notificaciones}}
Registro Mercantil: {{registro_mercantil}}
ROLECE: {{rolece}}
CNAE: {{cnae}}
PYME: {{pyme}}

Representante: {{representante}}
DNI/NIE: {{representante_nif}}
Cargo: {{representante_cargo}}
Escritura de poder: {{poder}}

Cuenta corriente (IBAN): {{iban}}`,
  },
  {
    id: "declaracion",
    nombre: "Declaración responsable",
    texto: `DECLARACIÓN RESPONSABLE

Expediente: {{expediente}}
Objeto: {{objeto}}
Órgano de contratación: {{organismo}}

${ENCABEZADO}

DECLARA BAJO SU RESPONSABILIDAD:

1. Que ostenta la representación de la sociedad que presenta la oferta.

2. Que la empresa cumple los requisitos de capacidad, solvencia económica, financiera y técnica o, en su caso, clasificación exigidos en los pliegos, y cuenta con las autorizaciones necesarias para ejercer la actividad.

3. Que ni la empresa ni sus administradores están incursos en las prohibiciones para contratar del artículo 71 de la Ley 9/2017, de 8 de noviembre, de Contratos del Sector Público.

4. Que la empresa está al corriente de sus obligaciones tributarias y con la Seguridad Social.

5. Que la empresa tiene la condición de PYME: {{pyme}}.

6. Que la empresa [COMPLETAR: pertenece / no pertenece] a un grupo empresarial y [COMPLETAR: concurre / no concurre] a esta licitación con otras empresas del mismo grupo.

7. Que el correo electrónico para notificaciones es {{email_notificaciones}}.

${FIRMA}`,
  },
  {
    id: "oferta",
    nombre: "Oferta económica",
    texto: `OFERTA ECONÓMICA

Expediente: {{expediente}}
Objeto: {{objeto}}
Órgano de contratación: {{organismo}}

${ENCABEZADO}

EXPONE que conoce los pliegos que rigen este contrato, los acepta íntegramente y se compromete a ejecutarlo por el siguiente precio:

Importe sin IVA: [COMPLETAR: importe] euros
IVA ([COMPLETAR: tipo] %): [COMPLETAR: cuota] euros
Importe total: [COMPLETAR: total] euros

Mejoras que se ofrecen: [COMPLETAR: mejoras ofertadas o «ninguna»]

${FIRMA}`,
  },
] as const

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** Documento que Word abre y permite editar; varios textos van seguidos, cada uno en página nueva. Los huecos salen en amarillo. */
export function aWord(...textos: string[]): string {
  const cuerpo = textos
    .map((texto) =>
      texto
        .split("\n")
        .map((l) => `<p>${escapar(l).replace(/\[COMPLETAR[^\]]*\]/g, '<span style="background:yellow">$&</span>') || "&nbsp;"}</p>`)
        .join("\n"),
    )
    .join('\n<br clear="all" style="page-break-before:always">\n')
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt}p{margin:0 0 6pt}</style></head><body>${cuerpo}</body></html>`
}

export function descargarWord(nombre: string, ...textos: string[]) {
  const url = URL.createObjectURL(new Blob(["\ufeff", aWord(...textos)], { type: "application/msword" }))
  const a = document.createElement("a")
  a.href = url
  a.download = nombre.replace(/[^\p{L}\p{N} ._-]+/gu, "-").trim() + ".doc"
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

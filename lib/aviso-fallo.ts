export const REPO_AVISOS = "saraatrapero/tranix"
const NUEVO = `https://github.com/${REPO_AVISOS}/issues/new`

export interface Fallo {
  pantalla: string
  pasos: string
  resultado: string
}

/** Ruta sin identificadores: el aviso no debe señalar a un cliente o pedido concreto. */
export const rutaGenerica = (ruta: string) =>
  ruta
    .split(/[?#]/)[0]
    .split("/")
    .map((t) => (/\d/.test(t) ? "[id]" : t))
    .join("/") || "/"

/** Red de seguridad: quita correos, DNI/CIF y números largos (teléfonos, códigos). No reconoce nombres. */
export const sinDatosPersonales = (t: string) =>
  t
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[correo]")
    .replace(/\b[A-Z]?\d{7,8}[A-Z]?\b/gi, "[documento]")
    .replace(/\+?\d(?:[\s.-]?\d){6,}/g, "[número]")

export const prepararFallo = (f: Fallo): Fallo => ({
  pantalla: rutaGenerica(f.pantalla).slice(0, 100),
  pasos: sinDatosPersonales(f.pasos).trim().slice(0, 1200),
  resultado: sinDatosPersonales(f.resultado).trim().slice(0, 1200),
})

export const tituloFallo = (f: Pick<Fallo, "pantalla">) => `Fallo en ${f.pantalla}`

/** Formulario de GitHub ya relleno. Lo revisa y lo envía la persona. */
export function enlaceAvisoFallo(fallo: Partial<Fallo> & { pantalla: string }): string {
  const f = prepararFallo({ pasos: "", resultado: "", ...fallo })
  const p = new URLSearchParams({ template: "fallo.yml", title: tituloFallo(f), pantalla: f.pantalla })
  if (f.pasos) p.set("pasos", f.pasos)
  if (f.resultado) p.set("resultado", f.resultado)
  return `${NUEVO}?${p}`
}

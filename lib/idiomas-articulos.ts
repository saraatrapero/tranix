// Idiomas de traducción de los artículos (el español es el idioma base)
export const IDIOMAS_ARTICULOS = [
  { codigo: "en", nombre: "Inglés" },
  { codigo: "fr", nombre: "Francés" },
  { codigo: "pt", nombre: "Portugués" },
] as const

export type CodigoIdioma = (typeof IDIOMAS_ARTICULOS)[number]["codigo"]

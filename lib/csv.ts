// Parser CSV: comillas, saltos de línea dentro de comillas, delimitador , o ;
export function parseCSV(texto: string): string[][] {
  const primera = texto.split(/\r?\n/)[0] || ""
  const delim = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : ","
  const filas: string[][] = []
  let fila: string[] = []
  let campo = ""
  let enComillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (enComillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++ }
      else if (c === '"') enComillas = false
      else campo += c
    } else if (c === '"') enComillas = true
    else if (c === delim) { fila.push(campo); campo = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++
      fila.push(campo); campo = ""
      if (fila.some((x) => x.trim() !== "")) filas.push(fila)
      fila = []
    } else campo += c
  }
  fila.push(campo)
  if (fila.some((x) => x.trim() !== "")) filas.push(fila)
  return filas
}

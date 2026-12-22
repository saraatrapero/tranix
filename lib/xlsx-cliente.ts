// Ayudas para crear y leer Excel (.xlsx) en el navegador
export async function descargarXlsx(
  nombreArchivo: string,
  cabecera: string[],
  filas: (string | number)[][],
  anchos?: number[],
  hoja = "Hoja1",
) {
  const { default: writeXlsxFile } = await import("write-excel-file/universal")
  const datos = [
    cabecera.map((v) => ({ value: v, fontWeight: "bold" })),
    ...filas.map((f) => f.map((v) => (typeof v === "number" ? { value: v, type: Number } : { value: String(v ?? ""), type: String }))),
  ]
  const blob = await (writeXlsxFile as any)(datos, {
    sheet: hoja,
    columns: (anchos || cabecera.map(() => 20)).map((width) => ({ width })),
    stickyRowsCount: 1,
  }).toBlob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function leerXlsx(file: File): Promise<unknown[][]> {
  const { readSheet } = await import("read-excel-file/universal-single-thread")
  return (await readSheet(await file.arrayBuffer())) as unknown[][]
}

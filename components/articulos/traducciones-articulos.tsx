"use client"

import type React from "react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Languages, Download, Upload, Sparkles, Loader2 } from "lucide-react"
import { IDIOMAS_ARTICULOS } from "@/lib/idiomas-articulos"
import { parseCSV } from "@/lib/csv"
import { listarParaTraducir, importarTraducciones, traducirLote, type FilaTraduccion } from "@/app/actions/traducciones-articulos-actions"

const norm = (t: unknown) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ")

export function TraduccionesArticulos() {
  const [abierto, setAbierto] = useState(false)
  const [idiomas, setIdiomas] = useState<string[]>(IDIOMAS_ARTICULOS.map((i) => i.codigo))
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState("")

  const alternar = (c: string) => setIdiomas((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))

  const descargar = async () => {
    setOcupado(true)
    setMensaje("")
    try {
      const res = await listarParaTraducir()
      if (!res.success || !res.data) return setMensaje(res.error || "No se pudieron cargar los artículos")
      if (res.data.length === 0) return setMensaje("No hay artículos")
      const langs = IDIOMAS_ARTICULOS.filter((i) => idiomas.includes(i.codigo))
      const cab: any[] = ["Código", "Nombre (ES)", "Descripción (ES)"]
      for (const l of langs) cab.push(`Nombre ${l.codigo.toUpperCase()}`, `Descripción ${l.codigo.toUpperCase()}`)
      const filas = res.data.map((a) => {
        const f: any[] = [a.codigo, a.nombre, a.descripcion]
        for (const l of langs) f.push(a.traducciones[l.codigo]?.nombre || "", a.traducciones[l.codigo]?.descripcion || "")
        return f
      })
      const datos = [cab.map((v) => ({ value: v, fontWeight: "bold" })), ...filas.map((f) => f.map((v) => ({ value: String(v ?? ""), type: String }))) ]
      const { default: writeXlsxFile } = await import("write-excel-file/universal")
      const blob = await (writeXlsxFile as any)(datos, {
        sheet: "Traducciones",
        columns: cab.map((_, i) => ({ width: i === 0 ? 16 : i % 2 === 1 ? 32 : 50 })),
        stickyRowsCount: 1,
      }).toBlob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `traducciones_articulos_${new Date().toISOString().split("T")[0]}.xlsx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      setMensaje("Excel descargado. No cambies la columna «Código»: es la que enlaza cada fila con su artículo.")
    } catch (e: any) {
      setMensaje("Error al crear el Excel: " + (e?.message || "desconocido"))
    } finally {
      setOcupado(false)
    }
  }

  const subir = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const input = ev.target
    const file = input.files?.[0]
    if (!file) return
    setOcupado(true)
    setMensaje("")
    try {
      let filas: unknown[][]
      if (file.name.toLowerCase().endsWith(".csv")) {
        filas = parseCSV((await file.text()).replace(/^\uFEFF/, ""))
      } else {
        const { readSheet } = await import("read-excel-file/universal-single-thread")
        filas = (await readSheet(await file.arrayBuffer())) as unknown[][]
      }
      if (filas.length < 2) return setMensaje("El archivo no tiene datos.")
      const cab = filas[0].map(norm)
      const iCodigo = cab.findIndex((c) => c === "codigo")
      if (iCodigo === -1) return setMensaje('No encuentro la columna "Código". Descarga el Excel desde aquí y rellénalo.')
      const columnas = IDIOMAS_ARTICULOS.map((l) => ({
        idioma: l.codigo as string,
        iNombre: cab.indexOf(`nombre ${l.codigo}`),
        iDesc: cab.indexOf(`descripcion ${l.codigo}`),
      })).filter((c) => c.iNombre >= 0 || c.iDesc >= 0)
      if (!columnas.length) return setMensaje("No encuentro columnas de idiomas (Nombre EN, Descripción EN, Nombre FR…).")

      const datos: FilaTraduccion[] = []
      for (const f of filas.slice(1)) {
        const codigo = String(f[iCodigo] ?? "").trim()
        if (!codigo) continue
        for (const c of columnas) {
          const nombre = c.iNombre >= 0 ? String(f[c.iNombre] ?? "").trim() : ""
          const descripcion = c.iDesc >= 0 ? String(f[c.iDesc] ?? "").trim() : ""
          if (nombre || descripcion) datos.push({ codigo, idioma: c.idioma, nombre, descripcion })
        }
      }
      if (!datos.length) return setMensaje("No hay ninguna traducción rellenada en el archivo.")
      const res: any = await importarTraducciones(datos)
      if (!res.success) return setMensaje(res.error)
      let msg = `Traducciones guardadas: ${res.guardadas}.`
      if (res.errores?.length) msg += ` Con error (${res.errores.length}): ` + res.errores.slice(0, 5).map((e: any) => `${e.codigo} (${e.error})`).join("; ")
      setMensaje(msg)
    } catch (e: any) {
      setMensaje("Error al leer el archivo: " + (e?.message || "desconocido"))
    } finally {
      setOcupado(false)
      input.value = ""
    }
  }

  const traducirIA = async () => {
    setOcupado(true)
    setMensaje("")
    try {
      const res = await listarParaTraducir()
      if (!res.success || !res.data) return setMensaje(res.error || "No se pudieron cargar los artículos")
      if (res.aviso) return setMensaje(res.aviso)
      const pendientes = res.data.filter((a) => a.nombre && idiomas.some((l) => !a.traducciones[l]?.nombre)).map((a) => a.codigo)
      if (!pendientes.length) return setMensaje("Todos los artículos ya tienen traducción en los idiomas elegidos.")
      let hechos = 0
      for (let i = 0; i < pendientes.length; i += 15) {
        setMensaje(`Traduciendo… ${Math.min(i + 15, pendientes.length)} de ${pendientes.length}`)
        const r: any = await traducirLote(pendientes.slice(i, i + 15), idiomas)
        if (!r.success) return setMensaje(`${r.error} (traducidos hasta ahora: ${hechos})`)
        hechos += r.traducidos || 0
      }
      setMensaje(`Hecho: ${hechos} artículos traducidos. Descarga el Excel para revisarlos y corregir lo que quieras.`)
    } catch (e: any) {
      setMensaje("Error al traducir: " + (e?.message || "desconocido"))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Languages className="w-4 h-4 mr-2" />
          Traducciones
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Traducir artículos</DialogTitle>
          <DialogDescription>El español es el idioma base. Elige los idiomas, descarga el Excel, escribe las traducciones y súbelo.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4">
            {IDIOMAS_ARTICULOS.map((l) => (
              <label key={l.codigo} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={idiomas.includes(l.codigo)} onChange={() => alternar(l.codigo)} />
                {l.nombre}
              </label>
            ))}
          </div>

          <Button variant="outline" className="w-full" onClick={descargar} disabled={ocupado || idiomas.length === 0}>
            <Download className="w-4 h-4 mr-2" />1. Descargar Excel para traducir
          </Button>

          <Button variant="outline" className="w-full" onClick={traducirIA} disabled={ocupado || idiomas.length === 0}>
            {ocupado ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
            (Opcional) Traducir con IA lo que falte
          </Button>

          <div className="space-y-2">
            <Label htmlFor="archivo-trad" className="flex items-center gap-2"><Upload className="w-4 h-4" />2. Subir el Excel con las traducciones</Label>
            <Input id="archivo-trad" type="file" accept=".xlsx,.csv" onChange={subir} disabled={ocupado} />
          </div>

          {mensaje && <p className="rounded-md bg-gray-50 p-3 text-sm text-gray-700">{mensaje}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}

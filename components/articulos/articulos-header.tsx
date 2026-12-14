"use client"

import type React from "react"

import { Button } from "@/components/ui/button"
import { Plus, Download, Upload, FileSpreadsheet, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import Link from "next/link"
import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AgenteCatalogo } from "@/components/articulos/agente-catalogo"
import { AgenteFotos } from "@/components/articulos/agente-fotos"
import { importarArticulos, getArticulos } from "@/app/actions/articulos-actions"

// Parser CSV: comillas, saltos de línea dentro de comillas, delimitador , o ;
function parseCSV(texto: string): string[][] {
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

interface ArticulosHeaderProps {
  onSearchChange?: (query: string) => void
}

export function ArticulosHeader({ onSearchChange }: ArticulosHeaderProps) {
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [importando, setImportando] = useState(false)
  const [exportando, setExportando] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value
    setSearchQuery(query)
    onSearchChange?.(query)
  }

  const handleExportar = async () => {
    setExportando(true)
    try {
      const res = await getArticulos()
      const articulos: any[] = res?.success && Array.isArray(res.data) ? res.data : []
      if (articulos.length === 0) {
        alert(res?.success === false ? res.error || "No se pudieron cargar los artículos" : "No hay artículos para exportar")
        return
      }
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
      const headers = ["Nombre", "Categoría", "Cantidad", "Precio por Día", "Estado", "Descripción"]
      const filas = articulos.map((a) =>
        [
          esc(a.nombre),
          esc(a.categoria),
          Number(a.stock_total ?? a.cantidad ?? 0),
          Number(a.precio_dia ?? 0),
          esc(a.estado || "activo"),
          esc(a.descripcion),
        ].join(","),
      )
      // BOM para que Excel respete los acentos
      const csvContent = "\uFEFF" + [headers.join(","), ...filas].join("\r\n")
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
      const link = document.createElement("a")
      const url = URL.createObjectURL(blob)
      link.setAttribute("href", url)
      link.setAttribute("download", `articulos_${new Date().toISOString().split("T")[0]}.csv`)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } finally {
      setExportando(false)
    }
  }

  const handleDescargarPlantilla = () => {
    const headers = ["Nombre", "Categoría", "Cantidad", "Precio por Día", "Estado", "Descripción"]
    const ejemploFila = ["Mesa de Ejemplo", "Mobiliario", "5", "20.00", "activo", "Descripción del artículo"]

    const csvContent = [headers.join(","), ejemploFila.map((campo) => `"${campo}"`).join(",")].join("\n")

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)
    link.setAttribute("href", url)
    link.setAttribute("download", "plantilla_articulos.csv")
    link.style.visibility = "hidden"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleImportar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return

    if (!file.name.toLowerCase().endsWith(".csv")) {
      alert("Por ahora solo se admite CSV. En Excel: Archivo → Guardar como → CSV (delimitado por comas o punto y coma).")
      input.value = ""
      return
    }

    setImportando(true)
    try {
      const texto = (await file.text()).replace(/^\uFEFF/, "")
      const filas = parseCSV(texto)
      if (filas.length < 2) {
        alert("El archivo no tiene datos. Descarga la plantilla y rellénala.")
        return
      }

      const norm = (t: string) =>
        t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
      const cabeceras = filas[0].map(norm)
      const idx = (...nombres: string[]) => cabeceras.findIndex((c) => nombres.includes(c))
      const iNombre = idx("nombre")
      if (iNombre === -1) {
        alert('No encuentro la columna "Nombre". Usa la plantilla.')
        return
      }
      const iCat = idx("categoria")
      const iCant = idx("cantidad")
      const iPrecio = idx("precio por dia", "precio_dia", "precio")
      const iEstado = idx("estado")
      const iDesc = idx("descripcion")
      const num = (v?: string) => {
        if (v === undefined || v.trim() === "") return undefined
        const n = Number(v.trim().replace(",", "."))
        return Number.isFinite(n) ? n : undefined
      }

      const datos = filas.slice(1).map((f) => ({
        nombre: f[iNombre] || "",
        categoria: iCat >= 0 ? f[iCat] : undefined,
        cantidad: iCant >= 0 ? num(f[iCant]) : undefined,
        precio_dia: iPrecio >= 0 ? num(f[iPrecio]) : undefined,
        estado: iEstado >= 0 ? f[iEstado] : undefined,
        descripcion: iDesc >= 0 ? f[iDesc] : undefined,
      }))

      const res: any = await importarArticulos(datos)
      if (res?.error && res.creados === undefined) {
        alert(res.error)
        return
      }
      let msg = `Artículos importados: ${res.creados} de ${res.total}.`
      if (res.errores?.length) {
        msg += `\n\nErrores:\n` + res.errores.slice(0, 10).map((e: any) => `Fila ${e.fila}: ${e.error}`).join("\n")
      }
      alert(msg)
      if (res.creados > 0) {
        setIsImportOpen(false)
        window.location.reload()
      }
    } catch (e: any) {
      alert("Error al importar: " + (e?.message || "desconocido"))
    } finally {
      setImportando(false)
      input.value = ""
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Artículos</h1>
          <p className="text-gray-500 mt-1">Gestiona tu inventario de artículos para alquiler</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleExportar} disabled={exportando}>
            <Download className="w-4 h-4 mr-2" />
            Exportar CSV
          </Button>

          <AgenteCatalogo />
          <AgenteFotos />

          <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Upload className="w-4 h-4 mr-2" />
                Importar Excel
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Importar Artículos</DialogTitle>
                <DialogDescription>Sube un archivo CSV con los datos de tus artículos (en Excel: Guardar como CSV)</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <Alert>
                  <FileSpreadsheet className="h-4 w-4" />
                  <AlertDescription>Descarga primero la plantilla para asegurar el formato correcto</AlertDescription>
                </Alert>

                <Button variant="outline" onClick={handleDescargarPlantilla} className="w-full bg-transparent">
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                  Descargar plantilla CSV
                </Button>

                <div className="space-y-2">
                  <Label htmlFor="archivo">Seleccionar Archivo</Label>
                  <Input id="archivo" type="file" accept=".csv" onChange={handleImportar} disabled={importando} />
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Link href="/articulos/nuevo">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Nuevo Artículo
            </Button>
          </Link>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
        <Input
          type="text"
          placeholder="Buscar por nombre, código, categoría o descripción..."
          value={searchQuery}
          onChange={handleSearchChange}
          className="pl-10"
        />
      </div>
    </div>
  )
}

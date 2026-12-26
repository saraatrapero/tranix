"use client"
import { avisar } from "@/lib/avisos"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FileText, Loader2, ScanLine, Upload } from "lucide-react"
import {
  leerFacturaProveedor,
  contabilizarFacturasProveedor,
  getFacturasProveedor,
  urlDocumentoFactura,
  type DatosFactura,
  type FacturaLeida,
} from "@/app/actions/facturas-proveedor-actions"


// ---- Escáner: carpeta de escaneo recordada (File System Access API) ----
const DB = "tranix-escaner"
const abrirDB = () =>
  new Promise<IDBDatabase>((ok, ko) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore("k")
    r.onsuccess = () => ok(r.result)
    r.onerror = () => ko(r.error)
  })
const guardarCarpeta = async (h: any) => {
  const db = await abrirDB()
  await new Promise<void>((ok, ko) => {
    const t = db.transaction("k", "readwrite")
    t.objectStore("k").put(h, "carpeta")
    t.oncomplete = () => ok()
    t.onerror = () => ko(t.error)
  })
}
const leerCarpeta = async (): Promise<any | null> => {
  try {
    const db = await abrirDB()
    return await new Promise((ok) => {
      const r = db.transaction("k").objectStore("k").get("carpeta")
      r.onsuccess = () => ok(r.result || null)
      r.onerror = () => ok(null)
    })
  } catch {
    return null
  }
}
const esDocumento = (n: string) => /\.(pdf|jpe?g|png|tiff?)$/i.test(n)
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function archivosNuevos(carpeta: any, desde: number): Promise<File[]> {
  const nuevos: File[] = []
  for await (const [nombre, h] of carpeta.entries()) {
    if (h.kind !== "file" || !esDocumento(nombre)) continue
    const f: File = await h.getFile()
    if (f.lastModified >= desde) nuevos.push(f)
  }
  return nuevos.sort((a, b) => b.lastModified - a.lastModified)
}

const euro = (n: number) => `${Number(n || 0).toFixed(2)} €`

export function ContabilizarFactura({ onProveedorCreado }: { onProveedorCreado?: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [leidas, setLeidas] = useState<(FacturaLeida & { sel: boolean })[]>([])
  const [abiertaIdx, setAbiertaIdx] = useState<number | null>(null)
  const [error, setError] = useState("")
  const [ok, setOk] = useState("")
  const [facturas, setFacturas] = useState<any[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const escanerRef = useRef<HTMLInputElement>(null)
  const corrida = useRef(0)
  const [esperando, setEsperando] = useState(false)
  const [carpetaNombre, setCarpetaNombre] = useState("")
  const [avisoEscaner, setAvisoEscaner] = useState("")

  const cargarFacturas = async () => {
    const r = await getFacturasProveedor()
    if (r.success) setFacturas(r.data)
  }

  useEffect(() => {
    if (abierto) cargarFacturas()
  }, [abierto])

  const reiniciar = () => {
    setArchivo(null)
    setLeidas([])
    setAbiertaIdx(null)
    setError("")
    if (inputRef.current) inputRef.current.value = ""
  }

  const elegirArchivo = async (f: File | null) => {
    reiniciar()
    setOk("")
    if (!f) return
    setArchivo(f)
    setLeyendo(true)
    const fd = new FormData()
    fd.append("file", f)
    const r = await leerFacturaProveedor(fd)
    setLeyendo(false)
    if (!r.success || !r.facturas) {
      setError(r.error || "No se pudo leer el documento")
      return
    }
    setLeidas(r.facturas.map((x) => ({ ...x, sel: !x.duplicada })))
    if (r.facturas.length === 1) setAbiertaIdx(0)
  }

  // Escanear: espera a que el escáner deje un archivo nuevo en la carpeta de escaneo y lo procesa
  const escanear = async (cambiarCarpeta = false) => {
    setAvisoEscaner("")
    const w: any = window
    if (!w.showDirectoryPicker) {
      // iPad / iPhone / Safari / Firefox: el selector de archivos ofrece "Escanear documentos" o la cámara
      escanerRef.current?.click()
      return
    }
    try {
      let carpeta = cambiarCarpeta ? null : await leerCarpeta()
      if (carpeta) {
        const perm = await carpeta.requestPermission?.({ mode: "read" })
        if (perm && perm !== "granted") carpeta = null
      }
      if (!carpeta) {
        carpeta = await w.showDirectoryPicker({ id: "tranix-escaner", mode: "read" })
        await guardarCarpeta(carpeta)
      }
      setCarpetaNombre(carpeta.name)
      setEsperando(true)
      const mi = ++corrida.current
      const t0 = Date.now() - 2000
      let ultimoTam = -1
      let ultimoNombre = ""
      const limite = Date.now() + 5 * 60 * 1000
      while (corrida.current === mi && Date.now() < limite) {
        const nuevos = await archivosNuevos(carpeta, t0)
        const f = nuevos[0]
        if (f) {
          // Estable: el escáner ha terminado de escribir cuando el tamaño no cambia entre lecturas
          if (f.name === ultimoNombre && f.size === ultimoTam && f.size > 0) {
            setEsperando(false)
            await elegirArchivo(f)
            return
          }
          ultimoNombre = f.name
          ultimoTam = f.size
        }
        await pausa(1500)
      }
      if (corrida.current !== mi) return
      setEsperando(false)
      setAvisoEscaner("No ha llegado ningún escaneo en 5 minutos. Vuelve a pulsar Escanear.")
    } catch (e: any) {
      setEsperando(false)
      if (e?.name !== "AbortError") setAvisoEscaner("No se pudo acceder a la carpeta del escáner.")
    }
  }

  const set = (i: number, campo: keyof DatosFactura, valor: string) => {
    setLeidas((prev) =>
      prev.map((x, j) => {
        if (j !== i) return x
        const numericos: (keyof DatosFactura)[] = ["base_imponible", "tipo_iva", "cuota_iva", "retencion_irpf", "total"]
        const d: any = { ...x.datos, [campo]: numericos.includes(campo) ? Number(valor) || 0 : valor }
        if (campo === "base_imponible" || campo === "tipo_iva") d.cuota_iva = Math.round(d.base_imponible * d.tipo_iva) / 100
        if (["base_imponible", "tipo_iva", "cuota_iva", "retencion_irpf"].includes(campo)) {
          d.total = Math.round((d.base_imponible + d.cuota_iva - d.retencion_irpf) * 100) / 100
        }
        return { ...x, datos: d }
      }),
    )
  }

  const seleccionadas = leidas.filter((x) => x.sel)
  const nuevos = new Set(seleccionadas.filter((x) => !x.proveedor).map((x) => (x.datos.proveedor_nif || x.datos.proveedor_nombre).toUpperCase())).size

  const contabilizar = async () => {
    if (seleccionadas.length === 0) return
    setGuardando(true)
    setError("")
    const fd = new FormData()
    fd.append("datos", JSON.stringify(seleccionadas.map((x) => x.datos)))
    if (archivo) fd.append("file", archivo)
    const r = await contabilizarFacturasProveedor(fd)
    setGuardando(false)
    if (!r.success && r.contabilizadas === 0) {
      setError(r.error || "No se pudo contabilizar" + (r.fallos.length ? `: ${r.fallos.map((f) => `${f.numero} (${f.motivo})`).join(", ")}` : ""))
      return
    }
    let msg = `${r.contabilizadas} factura${r.contabilizadas === 1 ? "" : "s"} contabilizada${r.contabilizadas === 1 ? "" : "s"}.`
    if (r.proveedoresCreados.length) msg += ` Proveedores dados de alta: ${r.proveedoresCreados.join(", ")}.`
    if (r.fallos.length) msg += ` No se pudieron contabilizar: ${r.fallos.map((f) => `${f.numero} (${f.motivo})`).join(", ")}.`
    setOk(msg)
    reiniciar()
    cargarFacturas()
    if (r.proveedoresCreados.length) onProveedorCreado?.()
  }

  const verPdf = async (id: string) => {
    const r = await urlDocumentoFactura(id)
    if (r.success && r.url) window.open(r.url, "_blank")
    else avisar(r.error || "No se pudo abrir")
  }

  const campo = (i: number, label: string, k: keyof DatosFactura, tipo = "text", ancho = "") => (
    <div className={`space-y-1 ${ancho}`}>
      <Label className="text-xs text-gray-600">{label}</Label>
      <Input type={tipo} step={tipo === "number" ? "0.01" : undefined} value={(leidas[i]?.datos as any)?.[k] ?? ""} onChange={(e) => set(i, k, e.target.value)} />
    </div>
  )

  return (
    <>
      <Button variant="outline" onClick={() => setAbierto(true)}>
        <FileText className="w-4 h-4 mr-2" />
        Contabilizar factura
      </Button>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-white text-gray-900">
          <DialogHeader>
            <DialogTitle>Contabilizar factura de proveedor</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-lg border border-dashed border-gray-300 p-4 flex flex-wrap items-center gap-3">
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,image/*"
                className="hidden"
                onChange={(e) => elegirArchivo(e.target.files?.[0] || null)}
              />
              <Button type="button" onClick={() => inputRef.current?.click()} disabled={leyendo || guardando}>
                <Upload className="w-4 h-4 mr-2" />
                Adjuntar factura (PDF)
              </Button>
              <input
                ref={escanerRef}
                type="file"
                accept="application/pdf,image/*"
                className="hidden"
                onChange={(e) => elegirArchivo(e.target.files?.[0] || null)}
              />
              <Button type="button" variant="outline" onClick={() => escanear()} disabled={leyendo || guardando || esperando}>
                <ScanLine className="w-4 h-4 mr-2" />
                Escanear
              </Button>
              <span className="text-sm text-gray-600">{archivo ? archivo.name : "Se leerán todos los datos automáticamente"}</span>
              {esperando && (
                <div className="w-full text-sm bg-indigo-50 border border-indigo-200 rounded p-2 text-indigo-900 flex flex-wrap items-center gap-3">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    Escanea ahora en la impresora. Esperando el archivo nuevo en <strong>{carpetaNombre}</strong>...
                  </span>
                  <button type="button" className="underline text-xs" onClick={() => { corrida.current++; setEsperando(false) }}>
                    Cancelar
                  </button>
                  <button type="button" className="underline text-xs" onClick={() => { corrida.current++; escanear(true) }}>
                    Cambiar carpeta
                  </button>
                </div>
              )}
              {avisoEscaner && <p className="w-full text-xs text-amber-700">{avisoEscaner}</p>}
              {leyendo && (
                <span className="flex items-center gap-2 text-sm text-gray-600">
                  <Loader2 className="w-4 h-4 animate-spin" /> Leyendo factura...
                </span>
              )}
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            {ok && <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded p-2">{ok}</p>}

            {leidas.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <strong>{leidas.length}</strong> factura{leidas.length === 1 ? "" : "s"} detectada{leidas.length === 1 ? "" : "s"} ·{" "}
                    {seleccionadas.length} seleccionada{seleccionadas.length === 1 ? "" : "s"}
                    {nuevos > 0 ? ` · ${nuevos} proveedor${nuevos === 1 ? "" : "es"} nuevo${nuevos === 1 ? "" : "s"} (alta automática)` : ""}
                  </span>
                  <button
                    type="button"
                    className="text-xs underline text-indigo-600"
                    onClick={() => setLeidas((p) => p.map((x) => ({ ...x, sel: !p.every((y) => y.sel) })))}
                  >
                    {leidas.every((x) => x.sel) ? "Quitar todas" : "Marcar todas"}
                  </button>
                </div>

                {leidas.map((x, i) => {
                  const d = x.datos
                  const falta = !d.proveedor_nif || !d.numero_factura || !d.fecha_expedicion || !(d.total > 0)
                  return (
                    <div key={i} className={`border rounded-lg ${x.sel ? "border-indigo-300" : "border-gray-200 opacity-70"}`}>
                      <div className="flex flex-wrap items-center gap-3 p-2">
                        <input
                          type="checkbox"
                          className="w-4 h-4"
                          checked={x.sel}
                          onChange={(e) => setLeidas((p) => p.map((y, j) => (j === i ? { ...y, sel: e.target.checked } : y)))}
                        />
                        <button type="button" className="flex-1 min-w-[180px] text-left text-sm" onClick={() => setAbiertaIdx(abiertaIdx === i ? null : i)}>
                          <span className="font-medium">{d.proveedor_nombre || "(sin proveedor)"}</span>
                          <span className="text-gray-500">
                            {" "}
                            · {d.numero_factura || "sin nº"} · {d.proveedor_nif || "SIN CIF"}
                          </span>
                        </button>
                        <span className="text-sm font-medium">{euro(d.total)}</span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded border ${
                            x.proveedor ? "bg-green-50 border-green-200 text-green-800" : "bg-amber-50 border-amber-200 text-amber-800"
                          }`}
                        >
                          {x.proveedor ? "Proveedor existente" : "Proveedor nuevo"}
                        </span>
                        {x.duplicada && <span className="text-xs px-2 py-0.5 rounded border bg-red-50 border-red-200 text-red-700">Ya contabilizada</span>}
                        {falta && <span className="text-xs px-2 py-0.5 rounded border bg-red-50 border-red-200 text-red-700">Faltan datos</span>}
                      </div>

                      {abiertaIdx === i && (
                        <div className="p-3 border-t border-gray-200 space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {campo(i, "Nombre / razón social", "proveedor_nombre", "text", "md:col-span-2")}
                            {campo(i, "NIF / CIF", "proveedor_nif")}
                            {campo(i, "Dirección", "proveedor_direccion", "text", "md:col-span-3")}
                            {campo(i, "C. postal", "proveedor_codigo_postal")}
                            {campo(i, "Ciudad", "proveedor_ciudad")}
                            {campo(i, "Provincia", "proveedor_provincia")}
                            {campo(i, "Email", "proveedor_email")}
                            {campo(i, "Teléfono", "proveedor_telefono")}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {campo(i, "Nº de factura", "numero_factura")}
                            {campo(i, "Fecha", "fecha_expedicion", "date")}
                            {campo(i, "Concepto", "concepto")}
                            {campo(i, "Base imponible (€)", "base_imponible", "number")}
                            {campo(i, "IVA (%)", "tipo_iva", "number")}
                            {campo(i, "Cuota IVA (€)", "cuota_iva", "number")}
                            {campo(i, "Retención IRPF (€)", "retencion_irpf", "number")}
                            {campo(i, "Total (€)", "total", "number")}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={reiniciar} disabled={guardando}>
                    Descartar
                  </Button>
                  <Button type="button" onClick={contabilizar} disabled={guardando || seleccionadas.length === 0}>
                    {guardando ? "Contabilizando..." : `Contabilizar ${seleccionadas.length} factura${seleccionadas.length === 1 ? "" : "s"}`}
                  </Button>
                </div>
              </div>
            )}

            {facturas.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-gray-200">
                <h4 className="font-medium text-sm">Últimas facturas contabilizadas</h4>
                <div className="text-sm divide-y divide-gray-100 border border-gray-200 rounded">
                  {facturas.map((f) => (
                    <div key={f.id} className="flex flex-wrap items-center gap-3 p-2">
                      <span className="text-gray-500 w-24">{String(f.fecha_expedicion).slice(0, 10)}</span>
                      <span className="flex-1 min-w-[140px]">
                        {f.nombre_proveedor} · {f.numero_factura}
                      </span>
                      <span className="font-medium">{euro(f.total_factura)}</span>
                      {f.documento_url && (
                        <button type="button" className="text-indigo-600 underline text-xs" onClick={() => verPdf(f.id)}>
                          Ver PDF
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

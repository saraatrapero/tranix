"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ImageIcon, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { proponerFotosArticulos, asignarFotosLote, type PropuestaFoto } from "@/app/actions/fotos-articulos-actions"
import { importarImagenStock } from "@/app/actions/upload-actions"
import { updateArticulo } from "@/app/actions/articulos-actions"
import { confirmar } from "@/lib/confirmar"

export function AgenteFotos() {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [propuestas, setPropuestas] = useState<PropuestaFoto[]>([])
  const [pendientes, setPendientes] = useState(0)
  const [sel, setSel] = useState<Record<string, boolean>>({})
  const [elegida, setElegida] = useState<Record<string, number>>({})

  const buscar = async () => {
    setCargando(true)
    try {
      const r = await proponerFotosArticulos()
      if (!r.success) return toast.error(r.error || "No se pudo buscar")
      const d = r.data || []
      setPropuestas(d)
      setPendientes(r.pendientes || 0)
      setSel(Object.fromEntries(d.map((p) => [p.id, p.candidatas.length > 0])))
      setElegida(Object.fromEntries(d.map((p) => [p.id, 0])))
      if (d.length === 0) toast.info("Todos los artículos ya tienen foto")
    } finally {
      setCargando(false)
    }
  }

  const [progreso, setProgreso] = useState<string | null>(null)

  /** Asigna la primera foto a TODOS los artículos sin foto, en lotes, sin revisión. */
  const asignarTodas = async () => {
    if (!await confirmar("Se pondrá automáticamente la primera foto encontrada a todos los artículos sin foto. ¿Continuar?")) return
    setAplicando(true)
    let total = 0
    const omitidos: string[] = []
    try {
      for (let vuelta = 0; vuelta < 200; vuelta++) {
        setProgreso(`Asignadas ${total}${omitidos.length ? ` · sin resultado ${omitidos.length}` : ""}...`)
        const r = await asignarFotosLote(omitidos)
        if (!r.success) {
          toast.error(r.error || "Se interrumpió el proceso")
          break
        }
        total += r.asignados
        omitidos.push(...r.omitidos)
        if (r.restantes === 0) break
      }
      toast[omitidos.length ? "warning" : "success"](
        `${total} fotos asignadas${omitidos.length ? `; ${omitidos.length} sin resultado (ponlas a mano)` : ""}`,
      )
      setPropuestas([])
      router.refresh()
    } finally {
      setProgreso(null)
      setAplicando(false)
    }
  }

  const aplicar = async () => {
    setAplicando(true)
    let ok = 0
    let fallos = 0
    try {
      for (const p of propuestas.filter((x) => sel[x.id] && x.candidatas.length > 0)) {
        const foto = p.candidatas[elegida[p.id] ?? 0]
        const imp = await importarImagenStock(foto.url)
        if (!imp.success || !imp.url) {
          fallos++
          continue
        }
        for (const id of p.ids) {
          const r: any = await updateArticulo(id, { imagenes: [imp.url] })
          r?.success ? ok++ : fallos++
        }
      }
      toast[fallos ? "warning" : "success"](`${ok} fotos asignadas${fallos ? `, ${fallos} con error` : ""}`)
      setPropuestas([])
      router.refresh()
    } finally {
      setAplicando(false)
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <ImageIcon className="w-4 h-4 mr-2" />
          Poner fotos
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Poner fotos a los artículos</DialogTitle>
          <DialogDescription>
            Busca fotos de stock gratuitas parecidas al nombre de cada artículo que no tiene foto. Son orientativas, no tu artículo real. Elige la que mejor encaje y aplica.
          </DialogDescription>
        </DialogHeader>
        <Button variant="secondary" onClick={asignarTodas} disabled={cargando || aplicando}>
          {aplicando && progreso && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          {progreso || "Asignar automáticamente a todos los que no tienen foto"}
        </Button>
        <Button onClick={buscar} disabled={cargando || aplicando}>
          {cargando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          {cargando ? "Buscando fotos..." : propuestas.length ? "Volver a buscar" : "Buscar fotos"}
        </Button>
        {propuestas.length > 0 && (
          <div className="space-y-3">
            {pendientes > propuestas.length && (
              <p className="text-xs text-muted-foreground">
                Hay {pendientes} artículos sin foto; se trabaja por lotes. Aplica y vuelve a buscar para el siguiente.
              </p>
            )}
            {propuestas.map((p) => (
              <div key={p.id} className="border rounded-md p-3 space-y-2">
                <label className="flex items-center gap-2 font-medium">
                  <Checkbox
                    checked={!!sel[p.id]}
                    disabled={p.candidatas.length === 0}
                    onCheckedChange={(v) => setSel((s) => ({ ...s, [p.id]: !!v }))}
                  />
                  {p.nombre}
                  {p.ids.length > 1 && (
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                      se aplicará a los {p.ids.length} artículos con este nombre
                    </span>
                  )}
                  <span className="text-xs font-normal text-muted-foreground">(búsqueda: {p.consulta})</span>
                </label>
                {p.candidatas.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No se ha encontrado ninguna foto fiable (la IA descartó las que no mostraban el artículo). Puedes ponerla a mano desde el artículo.</p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {p.candidatas.map((f, i) => (
                      <button
                        type="button"
                        key={f.id}
                        onClick={() => setElegida((e) => ({ ...e, [p.id]: i }))}
                        className={`overflow-hidden rounded-md border-2 ${(elegida[p.id] ?? 0) === i ? "border-blue-600" : "border-transparent"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.miniatura} alt={p.nombre} className="aspect-square w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <Button onClick={aplicar} disabled={aplicando || !propuestas.some((p) => sel[p.id])}>
              {aplicando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Asignar fotos seleccionadas
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

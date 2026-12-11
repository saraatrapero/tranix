"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Sparkles, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { sugerirFichasArticulos, type FichaPropuesta } from "@/app/actions/agente-catalogo-actions"
import { updateArticulo } from "@/app/actions/articulos-actions"

export function AgenteCatalogo() {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [fichas, setFichas] = useState<FichaPropuesta[]>([])
  const [pendientes, setPendientes] = useState(0)
  const [sel, setSel] = useState<Record<string, boolean>>({})
  const [textos, setTextos] = useState<Record<string, string>>({})

  const generar = async () => {
    setCargando(true)
    try {
      const r = await sugerirFichasArticulos()
      if (!r.success) return toast.error(r.error || "No se pudo generar")
      const d = r.data || []
      setFichas(d)
      setPendientes(r.pendientes || 0)
      setSel(Object.fromEntries(d.map((f) => [f.id, true])))
      setTextos(Object.fromEntries(d.map((f) => [f.id, f.descripcion || ""])))
      if (d.length === 0) toast.info("No hay artículos con la ficha incompleta")
    } finally {
      setCargando(false)
    }
  }

  const aplicar = async () => {
    setAplicando(true)
    let ok = 0
    let fallos = 0
    try {
      for (const f of fichas.filter((x) => sel[x.id])) {
        const desc = f.descripcion ? (textos[f.id] || "").trim() : undefined
        const r: any = await updateArticulo(f.id, { descripcion: desc || undefined, categoria: f.categoria })
        r?.success ? ok++ : fallos++
      }
      toast[fallos ? "warning" : "success"](`${ok} artículos actualizados${fallos ? `, ${fallos} con error` : ""}`)
      setFichas([])
      router.refresh()
    } finally {
      setAplicando(false)
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Sparkles className="w-4 h-4 mr-2" />
          Completar fichas con IA
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Completar fichas con IA</DialogTitle>
          <DialogDescription>
            Propone descripción y categoría solo para artículos que no la tienen. Revisa y aplica; nada se guarda hasta que lo confirmes.
          </DialogDescription>
        </DialogHeader>
        <Button onClick={generar} disabled={cargando || aplicando}>
          {cargando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          {cargando ? "Analizando catálogo..." : fichas.length ? "Volver a generar" : "Buscar y proponer"}
        </Button>
        {fichas.length > 0 && (
          <div className="space-y-3">
            {pendientes > fichas.length && (
              <p className="text-xs text-muted-foreground">
                Hay {pendientes} artículos incompletos; se trabaja por lotes. Aplica y vuelve a generar para el siguiente lote.
              </p>
            )}
            {fichas.map((f) => (
              <div key={f.id} className="border rounded-md p-3 space-y-2">
                <label className="flex items-center gap-2 font-medium">
                  <Checkbox checked={!!sel[f.id]} onCheckedChange={(v) => setSel((s) => ({ ...s, [f.id]: !!v }))} />
                  {f.nombre}
                </label>
                {f.descripcion !== undefined && (
                  <Textarea rows={2} value={textos[f.id] || ""} onChange={(e) => setTextos((t) => ({ ...t, [f.id]: e.target.value }))} />
                )}
                {f.categoria && <p className="text-xs text-muted-foreground">Categoría propuesta: {f.categoria}</p>}
              </div>
            ))}
            <Button onClick={aplicar} disabled={aplicando || !fichas.some((f) => sel[f.id])}>
              {aplicando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Aplicar seleccionados
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

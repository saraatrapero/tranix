"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ImageIcon, Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import { buscarImagenesStock, importarImagenStock, type ImagenStock } from "@/app/actions/upload-actions"

export function BuscarImagenes({ consultaInicial, onElegida }: { consultaInicial?: string; onElegida: (url: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [q, setQ] = useState("")
  const [buscando, setBuscando] = useState(false)
  const [importando, setImportando] = useState<number | null>(null)
  const [fotos, setFotos] = useState<ImagenStock[]>([])

  const buscar = async () => {
    setBuscando(true)
    try {
      const r = await buscarImagenesStock(q)
      if (!r.success) return toast.error(r.error || "No se pudo buscar")
      setFotos(r.data || [])
      if (!r.data?.length) toast.info("Sin resultados")
    } finally {
      setBuscando(false)
    }
  }

  const elegir = async (f: ImagenStock) => {
    setImportando(f.id)
    try {
      const r = await importarImagenStock(f.url)
      if (!r.success || !r.url) return toast.error(r.error || "No se pudo importar")
      onElegida(r.url)
      toast.success("Imagen añadida")
      setAbierto(false)
    } finally {
      setImportando(null)
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(v) => {
        setAbierto(v)
        if (v && !q && consultaInicial) setQ(consultaInicial)
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <ImageIcon className="w-4 h-4 mr-2" />
          Buscar imagen
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Buscar imagen gratuita</DialogTitle>
          <DialogDescription>
            Fotos de stock de Pixabay (uso libre, sin atribución obligatoria). Son orientativas: no son tu artículo real.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), buscar())}
            placeholder="Ej.: silla chiavari dorada"
          />
          <Button type="button" onClick={buscar} disabled={buscando || q.trim().length < 2}>
            {buscando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {fotos.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => elegir(f)}
              disabled={importando !== null}
              className="relative border rounded-md overflow-hidden text-left hover:ring-2 ring-primary disabled:opacity-60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.miniatura} alt={`Foto de ${f.autor}`} className="w-full h-32 object-cover" loading="lazy" />
              <span className="block text-xs p-1 text-muted-foreground truncate">{f.autor}</span>
              {importando === f.id && (
                <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </span>
              )}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

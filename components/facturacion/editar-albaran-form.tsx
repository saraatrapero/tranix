"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, ArrowLeft } from "lucide-react"
import { getAlbaranDetalle } from "@/app/actions/facturacion-actions"
import { updateAlbaran } from "@/app/actions/albaranes-actions"
import { DireccionAutocomplete } from "@/components/ui/direccion-autocomplete"
import { getUsuariosPorRol } from "@/app/actions/admin-usuarios-actions"

export function EditarAlbaranForm({ albaranId }: { albaranId: string }) {
  const router = useRouter()
  const volver = useVolver("/facturacion")
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState("")
  const [firmado, setFirmado] = useState(false)
  const [conductores, setConductores] = useState<any[]>([])
  const [f, setF] = useState({
    numero_albaran: "",
    tipo: "entrega",
    fecha_emision: "",
    fecha_entrega: "",
    direccion_entrega: "",
    responsable_entrega: "",
    observaciones: "",
  })
  // Un albarán firmado queda bloqueado, salvo la dirección cuando está vacía (documento incompleto)
  const [direccionVacia, setDireccionVacia] = useState(false) // dirección vacía al cargar (no cambia al teclear)
  const direccionEditable = !firmado || direccionVacia
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))

  useEffect(() => {
    let vivo = true
    Promise.all([getAlbaranDetalle(albaranId), getUsuariosPorRol("conductor").catch(() => null)])
      .then(([r, c]: any[]) => {
        if (!vivo) return
        if (!r?.success || !r.data) {
          setError(r?.error || "No se pudo cargar el albarán")
          return
        }
        const a = r.data
        setFirmado(!!a.firma_cliente)
        const vacia = /^(direcci[oó]n no especificada|n\/d)?[\s,.\-]*$/i.test(String(a.direccion_entrega || "").trim())
        setDireccionVacia(vacia)
        setF({
          numero_albaran: a.numero_albaran || "",
          tipo: a.tipo || "entrega",
          fecha_emision: String(a.fecha_emision || "").slice(0, 10),
          fecha_entrega: String(a.fecha_entrega || "").slice(0, 10),
          direccion_entrega: vacia ? "" : a.direccion_entrega,
          responsable_entrega: a.responsable_entrega || "",
          observaciones: a.observaciones || "",
        })
        setConductores(c?.data || [])
      })
      .catch(() => vivo && setError("No se pudo cargar el albarán"))
      .finally(() => vivo && setCargando(false))
    return () => {
      vivo = false
    }
  }, [albaranId])

  const guardar = async () => {
    setError("")
    if (!f.numero_albaran.trim() || !f.direccion_entrega.trim()) {
      setError("El número y la dirección de entrega son obligatorios")
      return
    }
    setGuardando(true)
    try {
      const r = await updateAlbaran(albaranId, firmado ? { direccion_entrega: f.direccion_entrega.trim() } : {
        numero_albaran: f.numero_albaran.trim(),
        tipo: f.tipo as any,
        fecha_emision: f.fecha_emision || undefined,
        fecha_entrega: f.fecha_entrega || undefined,
        direccion_entrega: f.direccion_entrega.trim(),
        responsable_entrega: f.responsable_entrega || undefined,
        observaciones: f.observaciones,
      })
      if (!r.success) setError(r.error || "No se pudo guardar")
      else volver()
    } catch {
      setError("No se pudo guardar")
    } finally {
      setGuardando(false)
    }
  }

  const nombre = (c: any) => `${c.nombre || ""} ${c.apellidos || ""}`.trim() || c.username || c.email

  if (cargando) return <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando albarán...</p>

  return (
    <Card className="max-w-2xl bg-white">
      <CardHeader>
        <Button variant="ghost" size="sm" className="w-fit -ml-2" onClick={() => volver()}><ArrowLeft className="w-4 h-4 mr-1" /> Volver</Button>
        <CardTitle>Editar albarán {f.numero_albaran}</CardTitle>
        <CardDescription>{firmado ? (direccionVacia ? "Este albarán ya está firmado y bloqueado. Solo puedes añadir la dirección, que está vacía." : "Este albarán ya está firmado: está bloqueado y no se puede editar.") : "Cambia los datos y guarda."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><Label>Número</Label><Input value={f.numero_albaran} disabled={firmado} onChange={(e) => set("numero_albaran", e.target.value)} /></div>
          <div className="space-y-1">
            <Label>Tipo</Label>
            <Select value={f.tipo} onValueChange={(v) => set("tipo", v)} disabled={firmado}>
              <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="entrega">Entrega</SelectItem>
                <SelectItem value="recogida">Recogida</SelectItem>
                <SelectItem value="limpieza">Limpieza</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Fecha de emisión</Label><Input type="date" value={f.fecha_emision} disabled={firmado} onChange={(e) => set("fecha_emision", e.target.value)} /></div>
          <div className="space-y-1"><Label>Fecha de entrega/recogida</Label><Input type="date" value={f.fecha_entrega} disabled={firmado} onChange={(e) => set("fecha_entrega", e.target.value)} /></div>
        </div>
        <div className="space-y-1">
          <Label>Dirección de entrega</Label>
          <DireccionAutocomplete
            value={f.direccion_entrega}
            disabled={!direccionEditable}
            onChange={(v) => set("direccion_entrega", v)}
            onSelect={(d) => set("direccion_entrega", [d.calle, [d.codigo_postal, d.ciudad].filter(Boolean).join(" ")].filter(Boolean).join(", "))}
            placeholder="Escribe calle y número para buscar..."
          />
        </div>
        <div className="space-y-1">
          <Label>Conductor</Label>
          <Select value={f.responsable_entrega || "ninguno"} onValueChange={(v) => set("responsable_entrega", v === "ninguno" ? "" : v)} disabled={firmado}>
            <SelectTrigger className="bg-white"><SelectValue placeholder="Sin conductor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ninguno">Sin conductor</SelectItem>
              {conductores.map((c) => (<SelectItem key={c.id} value={c.id}>{nombre(c)}</SelectItem>))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label>Observaciones</Label><Textarea rows={3} value={f.observaciones} disabled={firmado} onChange={(e) => set("observaciones", e.target.value)} /></div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {direccionEditable && (
          <div className="flex gap-2">
            <Button onClick={guardar} disabled={guardando}>{guardando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Guardar cambios</Button>
            <Button variant="outline" onClick={() => volver()}>Cancelar</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

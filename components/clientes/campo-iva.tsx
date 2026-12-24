"use client"

import { Label } from "@/components/ui/label"
import { MOTIVOS_EXENCION, TIPOS_IVA } from "@/lib/iva"

const campo = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm"

/** Tipo de IVA del cliente (21 / 10 / 0) y, si es 0 %, el motivo que se imprimirá en sus facturas. */
export function CampoIva({
  tipo,
  motivo,
  onChange,
}: {
  tipo: number
  motivo: string
  onChange: (v: { tipo_iva: number; motivo_exencion: string }) => void
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor="tipo_iva">IVA de este cliente</Label>
      <select id="tipo_iva" className={campo} value={tipo} onChange={(e) => onChange({ tipo_iva: Number(e.target.value), motivo_exencion: Number(e.target.value) === 0 ? motivo : "" })}>
        {TIPOS_IVA.map((t) => (
          <option key={t} value={t}>
            {t === 21 ? "21 % (general)" : t === 10 ? "10 % (reducido)" : "0 % (exento / intracomunitario / no sujeto)"}
          </option>
        ))}
      </select>
      {tipo === 0 && (
        <div className="space-y-1">
          <Label htmlFor="motivo_exencion">Motivo (se imprime en presupuestos y facturas)</Label>
          <select id="motivo_exencion" className={campo} value={motivo} onChange={(e) => onChange({ tipo_iva: 0, motivo_exencion: e.target.value })}>
            <option value="">— Elige el motivo —</option>
            {MOTIVOS_EXENCION.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">Confirma con tu gestoría qué motivo corresponde a este cliente.</p>
        </div>
      )}
    </div>
  )
}

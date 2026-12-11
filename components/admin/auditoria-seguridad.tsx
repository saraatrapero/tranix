"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Shield, Loader2 } from "lucide-react"
import { ejecutarAuditoriaSeguridad, type InformeSeguridad } from "@/app/actions/seguridad-audit-actions"

const estilo = { critico: "bg-red-600 text-white", aviso: "bg-amber-500 text-white", info: "bg-slate-500 text-white" } as const
const etiqueta = { critico: "Crítico", aviso: "Aviso", info: "Info" } as const

export function AuditoriaSeguridad() {
  const [cargando, setCargando] = useState(false)
  const [informe, setInforme] = useState<InformeSeguridad | null>(null)
  const [error, setError] = useState("")

  const ejecutar = async () => {
    setCargando(true)
    setError("")
    try {
      const r = await ejecutarAuditoriaSeguridad()
      if (r.success && r.data) setInforme(r.data)
      else setError(r.error || "No se pudo ejecutar la auditoría")
    } finally {
      setCargando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="w-5 h-5" /> Auditoría de seguridad
        </CardTitle>
        <CardDescription>Revisa la configuración del servidor y las cuentas de usuario. Solo lectura.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button onClick={ejecutar} disabled={cargando}>
          {cargando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          {cargando ? "Revisando..." : "Ejecutar auditoría"}
        </Button>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {informe && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {informe.resumen.critico} críticos · {informe.resumen.aviso} avisos · {informe.resumen.info} informativos —{" "}
              {new Date(informe.generado).toLocaleString("es-ES")}
            </p>
            {informe.hallazgos.map((x, i) => (
              <div key={i} className="flex items-start gap-3 border rounded-md p-3">
                <Badge className={estilo[x.nivel]}>{etiqueta[x.nivel]}</Badge>
                <div>
                  <p className="font-medium">{x.titulo}</p>
                  <p className="text-sm text-muted-foreground">{x.detalle}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

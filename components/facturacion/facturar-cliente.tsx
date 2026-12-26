"use client"
import { avisar } from "@/lib/avisos"

import { useEffect, useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getClientes } from "@/app/actions/clientes-actions"
import { crearFacturaParaCliente } from "@/app/actions/facturacion-actions"
import { FilePlus2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"

export function FacturarCliente() {
  const [clientes, setClientes] = useState<any[]>([])
  const [clienteId, setClienteId] = useState<string>("")
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const volver = useVolver("/facturacion")

  useEffect(() => {
    const load = async () => {
      const res = await getClientes()
      if (res.success && res.data) setClientes(res.data)
    }
    load()
  }, [])

  const onGenerar = async () => {
    if (!clienteId) return
    startTransition(async () => {
      const res = await crearFacturaParaCliente(clienteId)
      if (res.success) {
        avisar("Factura creada: " + (res.data?.numero_factura || ""))
        volver()
      } else {
        avisar(res.error || "No se pudo crear la factura")
      }
    })
  }

  return (
    <div className="flex items-center gap-2">
      <Select value={clienteId} onValueChange={setClienteId}>
        <SelectTrigger className="w-56">
          <SelectValue placeholder="Seleccionar cliente" />
        </SelectTrigger>
        <SelectContent>
          {clientes.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.nombre} {c.empresa ? `- ${c.empresa}` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button onClick={onGenerar} disabled={!clienteId || isPending}>
        <FilePlus2 className="w-4 h-4 mr-2" />
        Facturar cliente
      </Button>
    </div>
  )
}

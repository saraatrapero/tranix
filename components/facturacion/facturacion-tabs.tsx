"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AlbaranesList } from "./albaranes-list"
import { FacturasList } from "./facturas-list"
import { FacturacionPorCliente } from "./facturacion-por-cliente"

export function FacturacionTabs() {
  return (
    <Tabs defaultValue="facturas" className="w-full">
      <TabsList className="grid w-full grid-cols-3 max-w-xl">
        <TabsTrigger value="facturas">Facturas</TabsTrigger>
        <TabsTrigger value="clientes">Por cliente</TabsTrigger>
        <TabsTrigger value="albaranes">Albaranes</TabsTrigger>
      </TabsList>
      <TabsContent value="facturas" className="mt-6">
        <FacturasList />
      </TabsContent>
      <TabsContent value="clientes" className="mt-6">
        <FacturacionPorCliente />
      </TabsContent>
      <TabsContent value="albaranes" className="mt-6">
        <AlbaranesList />
      </TabsContent>
    </Tabs>
  )
}

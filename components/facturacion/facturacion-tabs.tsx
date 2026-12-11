"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AlbaranesList } from "./albaranes-list"
import { FacturasList } from "./facturas-list"
import { FacturacionPorCliente } from "./facturacion-por-cliente"
import { FacturasProveedorPanel } from "./facturas-proveedor-panel"

export function FacturacionTabs() {
  return (
    <Tabs defaultValue="clientes-emitidas" className="w-full">
      <TabsList className="grid w-full grid-cols-2 max-w-md">
        <TabsTrigger value="clientes-emitidas">Clientes</TabsTrigger>
        <TabsTrigger value="proveedores-recibidas">Proveedores</TabsTrigger>
      </TabsList>

      <TabsContent value="clientes-emitidas" className="mt-6">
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
      </TabsContent>

      <TabsContent value="proveedores-recibidas" className="mt-6">
        <FacturasProveedorPanel />
      </TabsContent>
    </Tabs>
  )
}

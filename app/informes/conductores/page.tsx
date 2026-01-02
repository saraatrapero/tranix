"use client"

import { Sidebar } from "@/components/sidebar"
import { InformeConductores } from "@/components/informes/informe-conductores"

export default function InformeConductoresPage() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 p-8">
        <InformeConductores />
      </div>
    </div>
  )
}

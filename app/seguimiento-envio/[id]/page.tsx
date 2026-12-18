import { SeguimientoCliente } from "@/components/flota/seguimiento-cliente"

export const dynamic = "force-dynamic"

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params
  const { t } = await searchParams
  return <SeguimientoCliente id={id} token={t || ""} />
}

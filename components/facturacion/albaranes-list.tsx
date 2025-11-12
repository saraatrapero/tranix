"use client"
import React, { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Eye, Download, Edit, Trash2, Search, Ligature as Signature } from "lucide-react"
import { getAlbaranesConJerarquia, type Albaran } from "@/app/actions/albaranes-actions"
import { getAlbaranDetalle } from "@/app/actions/facturacion-actions"
import { getCurrentUser } from "@/app/actions/auth-actions"
import { useRouter } from "next/navigation"
import { SignatureModal } from "./signature-modal"
import { AlbaranConSubalbaranes } from "./albaran-con-subalbaranes"
import { Separator } from "@/components/ui/separator"

// *** TIPADO Y DATOS DE EJEMPLO para reserva (fallback) ***
// interface Albaran {
//   id: string
//   numero_albaran: string
//   pedido_id: string | null
//   fecha_emision: string
//   fecha_entrega: string | null
//   estado: string
//   direccion_entrega: string
//   observaciones: string | null
//   responsable_entrega: string | null
//   firma_cliente: string | null
//   created_at: string
//   updated_at: string
//   // Campos calculados o de JOIN
//   cliente?: string
//   empresa?: string
//   pedido?: string
// }

// const albaranesData: Albaran[] = [
//   {
//     id: "1",
//     numero_albaran: "ALB-2025-001",
//     pedido_id: "1",
//     pedido: "PED-2025-001",
//     cliente: "María García R.",
//     empresa: "Eventos Elegantes SL",
//     fecha_emision: "2025-01-10",
//     fecha_entrega: "2025-01-15",
//     direccion_entrega: "Hotel Majestic...",
//     estado: "entregado",
//     observaciones: null,
//     responsable_entrega: null,
//     firma_cliente: null,
//     created_at: new Date().toISOString(),
//     updated_at: new Date().toISOString(),
//   },
// ]

// Mapping de colores y etiquetas
const statusColors: { [key: string]: "default" | "secondary" | "destructive" | "outline" } = {
  entregado: "default",
  pendiente: "secondary",
  cancelado: "destructive",
  borrador: "outline",
}

const statusLabels: { [key: string]: string } = {
  entregado: "Entregado",
  pendiente: "Pendiente",
  cancelado: "Cancelado",
  borrador: "Borrador",
}

export function AlbaranesList() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState("")
  const [albaranes, setAlbaranes] = useState<Albaran[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showSignatureModal, setShowSignatureModal] = useState(false)
  const [selectedAlbaran, setSelectedAlbaran] = useState<Albaran | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detalles, setDetalles] = useState<Record<string, any>>({})
  const [currentUser, setCurrentUser] = useState<any>(null)

  // Función para manejar la firma
  const handleSign = (albaran: Albaran) => {
    setSelectedAlbaran(albaran)
    setShowSignatureModal(true)
  }

  // Función para manejar la edición (navegación)
  const handleEdit = (albaranId: string) => {
    // RUTA CORREGIDA: Apunta a /app/facturacion/albaran/editar/[albaranId]/page.tsx
    router.push(`/facturacion/albaran/editar/${albaranId}`)
  }

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Obtener usuario actual
        const userResult = await getCurrentUser()
        let user = null
        if (userResult.success && userResult.data) {
          user = userResult.data
          setCurrentUser(user)
        }

        // Filtrar albaranes según perfil
        const filtros = user?.perfil === 'conductor' 
          ? { conductorId: user.id } 
          : undefined

        console.log("[v0] Usuario actual:", { id: user?.id, perfil: user?.perfil, filtros })

        const data = await getAlbaranesConJerarquia(filtros)
        setAlbaranes(data)
        
        console.log("[v0] Albaranes con jerarquía cargados:", data.length, user?.perfil === 'conductor' ? '(solo del conductor)' : '(todos)')
        console.log("[v0] Subalbaranes encontrados:", data.reduce((acc: number, a: any) => acc + (a.subalbaranes?.length || 0), 0))
      } catch (error) {
        console.error("[v0] Error cargando datos:", error)
        setAlbaranes([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchData()
  }, [])

  const filteredAlbaranes = albaranes.filter((albaran) => {
    const searchLower = searchTerm.toLowerCase()
    return (
      albaran.numero_albaran.toLowerCase().includes(searchLower) ||
      (albaran.cliente?.nombre && albaran.cliente.nombre.toLowerCase().includes(searchLower)) ||
      (albaran.cliente?.email && albaran.cliente.email.toLowerCase().includes(searchLower)) ||
      (albaran.pedido?.numero_pedido && albaran.pedido.numero_pedido.toLowerCase().includes(searchLower)) ||
      (albaran.tipo && albaran.tipo.toLowerCase().includes(searchLower)) ||
      (albaran.estado && albaran.estado.toLowerCase().includes(searchLower))
    )
  })

  if (isLoading) {
    return <div className="text-center p-8 text-lg font-medium">Cargando albaranes...</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por ID, Cliente, Email, Pedido, Tipo o Estado..."
            className="pl-9 w-[400px]"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <Button onClick={() => router.push("/facturacion/albaran/nuevo")}>Crear Nuevo Albarán</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-6 py-3 w-12 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    {/* Expandir */}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Tipo
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Cliente/Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Fecha Entrega
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Estado
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Firma
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="bg-card divide-y divide-border">
                {filteredAlbaranes.length > 0 ? (
                  filteredAlbaranes.map((albaran) => (
                    <React.Fragment key={albaran.id}>
                      <AlbaranConSubalbaranes
                        albaran={albaran}
                        onSignSubalbaran={(subalbaran) => {
                          // Firmar subalbaran
                          setSelectedAlbaran(subalbaran as any)
                          setShowSignatureModal(true)
                        }}
                        onViewSubalbaranDetails={async (subalbaranId) => {
                          // Ver detalles del subalbaran
                          const res = await getAlbaranDetalle(subalbaranId)
                          if (res.success) {
                            setDetalles((d) => ({ ...d, [subalbaranId]: res.data }))
                            setExpandedId(subalbaranId)
                          }
                        }}
                      >
                        <>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-card-foreground">
                            {albaran.numero_albaran}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <Badge 
                              variant={albaran.tipo === 'entrega' ? 'default' : 'outline'}
                              className={albaran.tipo === 'entrega' ? 'bg-green-100 text-green-800 border-green-300' : 'bg-orange-100 text-orange-800 border-orange-300'}
                            >
                              {albaran.tipo === 'entrega' ? '📦 Entrega' : '🔄 Recogida'}
                            </Badge>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-card-foreground">{albaran.cliente?.nombre}</div>
                            <div className="text-xs text-muted-foreground">{albaran.cliente?.email}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                            {albaran.fecha_entrega || "Sin fecha"}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {/* Estado del albarán padre basado en subalbaranes */}
                            {(() => {
                              const subalbaranes = albaran.subalbaranes || []
                              const totalSub = subalbaranes.length
                              const firmadosSub = subalbaranes.filter((s: any) => s.firma_cliente).length
                              
                              // Si no tiene subalbaranes, mostrar estado normal
                              if (totalSub === 0) {
                                return (
                                  <Badge variant={statusColors[albaran.estado] || "outline"}>
                                    {statusLabels[albaran.estado] || albaran.estado}
                                  </Badge>
                                )
                              }
                              
                              // Calcular progreso
                              const porcentaje = Math.round((firmadosSub / totalSub) * 100)
                              
                              // Color según progreso
                              let badgeClass = ""
                              let label = ""
                              if (firmadosSub === 0) {
                                // 0% - ROJO
                                badgeClass = "bg-red-500 text-white hover:bg-red-600"
                                label = "Pendiente"
                              } else if (firmadosSub < totalSub) {
                                // 1-99% - AMARILLO
                                badgeClass = "bg-yellow-500 text-white hover:bg-yellow-600"
                                label = `Parcial (${porcentaje}%)`
                              } else {
                                // 100% - VERDE
                                badgeClass = "bg-green-500 text-white hover:bg-green-600"
                                label = "Completado"
                              }
                              
                              return (
                                <div className="flex flex-col gap-1">
                                  <Badge className={badgeClass}>
                                    {label}
                                  </Badge>
                                  <span className="text-xs text-muted-foreground">
                                    {firmadosSub}/{totalSub} servicios
                                  </span>
                                </div>
                              )
                            })()}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            {/* Badge de firma del albarán padre (solo si no tiene subalbaranes) */}
                            {albaran.subalbaranes && albaran.subalbaranes.length > 0 ? (
                              <span className="text-xs text-muted-foreground italic">Ver subalbaranes ↓</span>
                            ) : (
                              <Badge
                                variant={albaran.firma_cliente ? "default" : "secondary"}
                                className={
                                  albaran.firma_cliente ? "bg-green-500 hover:bg-green-600" : "bg-red-500 hover:bg-red-600"
                                }
                              >
                                {albaran.firma_cliente ? "✓ Firmado" : "Pendiente"}
                              </Badge>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={async () => {
                                    const next = expandedId === albaran.id ? null : albaran.id
                                    setExpandedId(next)
                                    if (next && !detalles[albaran.id]) {
                                      const res = await getAlbaranDetalle(albaran.id)
                                      if (res.success) {
                                        setDetalles((d) => ({ ...d, [albaran.id]: res.data }))
                                      }
                                    }
                                  }}
                                >
                                  <Eye className="mr-2 h-4 w-4" />
                                  {expandedId === albaran.id ? "Ocultar Detalles" : "Ver Detalles"}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleEdit(albaran.id)} disabled={!!albaran.firma_cliente}>
                                  <Edit className="mr-2 h-4 w-4" />
                                  Editar {!albaran.firma_cliente ? "" : "(Bloqueado)"}
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <a 
                                    href={`/api/albaranes/${albaran.id}/pdf`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => console.log("[v0] Abriendo PDF del albarán:", albaran.id)}
                                  >
                                    <Download className="mr-2 h-4 w-4" />
                                    Ver PDF
                                  </a>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleSign(albaran)} disabled={!!albaran.firma_cliente}>
                                  <Signature className="mr-2 h-4 w-4" />
                                  Firmar {!albaran.firma_cliente ? "" : "(Firmado)"}
                                </DropdownMenuItem>
                                <DropdownMenuItem className="text-red-600">
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Eliminar
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </>
                      </AlbaranConSubalbaranes>
                      {expandedId === albaran.id && (
                        <tr>
                          <td colSpan={8} className="px-6 py-4 bg-muted/20">
                            <AlbaranDetalleCard detalle={detalles[albaran.id]} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground">
                      No se encontraron albaranes o la tabla de Supabase está vacía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Modal de Firma */}
      {selectedAlbaran && (
        <SignatureModal
          isOpen={showSignatureModal}
          onClose={() => setShowSignatureModal(false)}
          albaranId={selectedAlbaran.id}
          onSignatureSave={() => {
            setShowSignatureModal(false)
            window.location.reload()
          }}
        />
      )}
    </div>
  )
}

function AlbaranDetalleCard({ detalle }: { detalle: any }) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("")

  useEffect(() => {
    async function genQR() {
      if (!detalle || detalle.firma_cliente) return
      try {
        const QRCode = (await import("qrcode")).default
        const signUrl = `${window.location.origin}/facturacion/albaran/firmar/${detalle.id}`
        const dataUrl = await QRCode.toDataURL(signUrl, { width: 200, margin: 1 })
        setQrDataUrl(dataUrl)
      } catch (e) {
        console.error("QR error", e)
      }
    }
    genQR()
  }, [detalle?.id, detalle?.firma_cliente])

  if (!detalle) {
    return <div className="text-sm text-muted-foreground">Cargando detalle…</div>
  }

  const albaran = detalle
  const pedido = detalle.pedido
  const cliente = detalle.cliente
  const items = detalle.items || []

  // Parsear firma_cliente si existe (viene como JSON string)
  let firmaData: { nombre?: string; dni?: string; firma?: string } | null = null
  if (albaran.firma_cliente) {
    try {
      firmaData = typeof albaran.firma_cliente === 'string' 
        ? JSON.parse(albaran.firma_cliente) 
        : albaran.firma_cliente
    } catch (e) {
      console.error("Error parseando firma_cliente:", e)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-4">
        <div>
          <div className="text-xs uppercase text-muted-foreground">Pedido</div>
          <div className="text-sm">
            {pedido?.numero_pedido ? `#${pedido.numero_pedido}` : "Sin número"} ·
            {" "}{pedido?.fecha_inicio ? new Date(pedido.fecha_inicio).toLocaleDateString() : ""}
            {pedido?.fecha_fin ? ` → ${new Date(pedido.fecha_fin).toLocaleDateString()}` : ""}
          </div>
          <div className="text-xs text-muted-foreground">
            {pedido?.calle || ""} {pedido?.codigo_postal || ""} {pedido?.ciudad || ""}
          </div>
        </div>
        <Separator />
        <div>
          <div className="text-xs uppercase text-muted-foreground mb-2">Artículos</div>
          {items.length === 0 ? (
            <div className="text-sm text-muted-foreground">Sin líneas</div>
          ) : (
            <div className="space-y-2">
              {items.map((it: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between text-sm">
                  <div className="truncate pr-2">{it.articulo_nombre}</div>
                  <div className="text-muted-foreground">x{it.cantidad}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="space-y-4">
        <div>
          <div className="text-xs uppercase text-muted-foreground">Cliente</div>
          <div className="text-sm font-medium">{cliente?.nombre || ""}</div>
          {cliente?.empresa && <div className="text-sm">{cliente.empresa}</div>}
          <div className="text-xs text-muted-foreground">{cliente?.email || ""}</div>
          <div className="text-xs text-muted-foreground">{cliente?.telefono || ""}</div>
          {cliente?.nif && <div className="text-xs text-muted-foreground">NIF: {cliente.nif}</div>}
        </div>
        <Separator />
        <div>
          <div className="text-xs uppercase text-muted-foreground mb-2">Firma</div>
          {firmaData ? (
            <div className="space-y-2">
              <div className="text-sm">
                <div><strong>Firmante:</strong> {firmaData.nombre || "-"}</div>
                <div><strong>DNI:</strong> {firmaData.dni || "-"}</div>
              </div>
              {firmaData.firma && (
                <img
                  src={firmaData.firma}
                  alt="Firma"
                  className="mt-2 border rounded-md max-h-32 object-contain bg-white w-full"
                />
              )}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">Pendiente de firma</div>
          )}
        </div>
        <Separator />
        <div>
          <div className="text-xs uppercase text-muted-foreground">Responsable Entrega</div>
          <div className="text-sm">{albaran.responsable_entrega || "-"}</div>
        </div>
        <Separator />
        <div>
          <div className="text-xs uppercase text-muted-foreground">Observaciones</div>
          <div className="text-sm whitespace-pre-wrap">
            {albaran.observaciones?.trim() || "Sin observaciones"}
          </div>
        </div>
      </div>
      <div className="lg:col-span-3 flex items-center justify-between border-t pt-4">
        <a
          href={`/api/albaranes/${albaran.id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => console.log("[v0] Abriendo PDF del albarán:", albaran.id)}
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Ver PDF del albarán
        </a>
        {!firmaData && (
          <div className="flex items-center gap-3">
            {qrDataUrl && (
              <img src={qrDataUrl} alt="QR para firmar" className="h-24 w-24 bg-white p-1 rounded border" />
            )}
            <div className="text-xs">
              <div className="uppercase text-muted-foreground mb-1">Firmar desde móvil</div>
              <a
                href={`/facturacion/albaran/firmar/${albaran.id}`}
                className="text-primary hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {typeof window !== "undefined"
                  ? `${window.location.origin}/facturacion/albaran/firmar/${albaran.id}`
                  : `/facturacion/albaran/firmar/${albaran.id}`}
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )}

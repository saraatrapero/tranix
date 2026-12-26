"use client"
import { logger } from "@/lib/logger"
import React, { useState, useEffect, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Eye, Download, Edit, Trash2, Search, Ligature as Signature, ChevronDown, ChevronRight } from "lucide-react"
import { getAlbaranesConJerarquia, type Albaran } from "@/app/actions/albaranes-actions"
import { getAlbaranDetalle } from "@/app/actions/facturacion-actions"
import { getCurrentUser } from "@/app/actions/auth-actions"
import { useRouter } from "next/navigation"
import { SignatureModal } from "./signature-modal"
import { AlbaranConSubalbaranes } from "./albaran-con-subalbaranes"
import { Separator } from "@/components/ui/separator"
import { infoServicio } from "@/lib/servicio-albaran"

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
  const [visibleGroups, setVisibleGroups] = useState(50)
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

        logger.log("[v0] Usuario actual:", { id: user?.id, perfil: user?.perfil, filtros })

        const data = await getAlbaranesConJerarquia(filtros)
        setAlbaranes(data)
        
        logger.log("[v0] Albaranes con jerarquía cargados:", data.length, user?.perfil === 'conductor' ? '(solo del conductor)' : '(todos)')
        logger.log("[v0] Subalbaranes encontrados:", data.reduce((acc: number, a: any) => acc + (a.subalbaranes?.length || 0), 0))
      } catch (error) {
        console.error("[v0] Error cargando datos:", error)
        setAlbaranes([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchData()
  }, [])

  useEffect(() => {
    setVisibleGroups(50)
  }, [searchTerm])

  // Cada servicio extra (limpieza, montaje, transportes...) es un subalbarán: se muestra como fila propia, junto a su pedido
  const albaranesPlanos = useMemo(
    () =>
      albaranes.flatMap((a: any) => [
        a,
        ...((a.subalbaranes || []) as any[]).map((sub) => ({
          ...sub,
          es_subalbaran: true,
          pedido_id: a.pedido_id,
          pedido: a.pedido,
          cliente: a.cliente,
          padre_numero: a.numero_albaran,
          fecha_emision: sub.fecha_emision || a.fecha_emision,
        })),
      ]),
    [albaranes],
  )

  const filteredAlbaranes = albaranesPlanos.filter((albaran: any) => {
    const searchLower = searchTerm.toLowerCase()
    return (
      albaran.numero_albaran.toLowerCase().includes(searchLower) ||
      (albaran.cliente?.nombre && albaran.cliente.nombre.toLowerCase().includes(searchLower)) ||
      (albaran.cliente?.email && albaran.cliente.email.toLowerCase().includes(searchLower)) ||
      (albaran.pedido?.numero_pedido && albaran.pedido.numero_pedido.toLowerCase().includes(searchLower)) ||
      (albaran.tipo && albaran.tipo.toLowerCase().includes(searchLower)) ||
      infoServicio(albaran).detalle.toLowerCase().includes(searchLower) ||
      String(albaran.observaciones || "").toLowerCase().includes(searchLower) ||
      (albaran.estado && albaran.estado.toLowerCase().includes(searchLower))
    )
  })

  // Función para obtener el número base del albarán (sin el sufijo -E, -R, -L1, etc.)
  const getNumeroBase = (numero: string) => {
    // Quitar sufijos como -E, -R, -L1, -L2, etc. o -1, -2, etc.
    return numero.replace(/-(E|R|L\d+|S\d+|\d+)$/i, '').replace(/-(E|R)$/i, '')
  }

  // Agrupar albaranes por número base
  const totalGrupos = useMemo(
    () => new Set(filteredAlbaranes.map((a) => getNumeroBase(a.numero_albaran))).size,
    [filteredAlbaranes],
  )

  const albaranesAgrupados = useMemo(() => {
    const grupos: { [key: string]: Albaran[] } = {}
    
    // Paginación por grupo: solo se pintan los primeros N números base (el resto con "Mostrar más")
    const basesVisibles = new Set<string>()
    for (const alb of filteredAlbaranes) {
      const b = getNumeroBase(alb.numero_albaran)
      if (basesVisibles.size < visibleGroups || basesVisibles.has(b)) basesVisibles.add(b)
    }

    filteredAlbaranes.forEach(albaran => {
      const numeroBase = getNumeroBase(albaran.numero_albaran)
      if (!basesVisibles.has(numeroBase)) return
      if (!grupos[numeroBase]) {
        grupos[numeroBase] = []
      }
      grupos[numeroBase].push(albaran)
    })
    
    // Ordenar cada grupo por tipo: E primero, R segundo, L1, L2, etc.
    Object.keys(grupos).forEach(key => {
      grupos[key].sort((a, b) => {
        const getSuffix = (num: string) => {
          const match = num.match(/-(E|R|L\d+|S\d+|\d+)$/i)
          return match ? match[1].toUpperCase() : ''
        }
        const sufA = getSuffix(a.numero_albaran)
        const sufB = getSuffix(b.numero_albaran)
        
        // Orden: E < R < L1 < L2 < ... < números
        const orden = (suf: string) => {
          if (suf === 'E') return 0
          if (suf === 'R') return 1
          if (suf.startsWith('L')) return 2 + parseInt(suf.slice(1) || '0')
          if (suf.startsWith('S')) return 50 + parseInt(suf.slice(1) || '0')
          return 100 + parseInt(suf || '0')
        }
        
        return orden(sufA) - orden(sufB)
      })
    })
    
    return grupos
  }, [filteredAlbaranes, visibleGroups])

  // Albaranes agrupados primero por cliente, ordenados por su último movimiento
  const [clientesAbiertos, setClientesAbiertos] = useState<Record<string, boolean>>({})
  const clientesAlbaranes = useMemo(() => {
    type CG = {
      clave: string
      nombre: string
      email: string
      ultimo: string
      multiples: [string, Albaran[]][]
      simples: [string, Albaran[]][]
    }
    const mapa = new Map<string, CG>()
    for (const entrada of Object.entries(albaranesAgrupados) as [string, Albaran[]][]) {
      const primero = entrada[1][0] as any
      const id = primero?.cliente?.id || primero?.cliente_id
      const nombre = String(primero?.cliente?.nombre || "").trim()
      const clave = id ? `id:${id}` : `n:${nombre.toLowerCase() || "sin-cliente"}`
      let g = mapa.get(clave)
      if (!g) {
        g = { clave, nombre: nombre || "Sin cliente", email: primero?.cliente?.email || "", ultimo: "", multiples: [], simples: [] }
        mapa.set(clave, g)
      }
      for (const a of entrada[1] as any[]) {
        const f = String(a.updated_at || a.created_at || a.fecha_emision || "")
        if (f > g.ultimo) g.ultimo = f
      }
      ;(entrada[1].length > 1 ? g.multiples : g.simples).push(entrada)
    }
    return [...mapa.values()].sort((a, b) => b.ultimo.localeCompare(a.ultimo))
  }, [albaranesAgrupados])

  // Estado para controlar qué grupos están expandidos
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())

  const toggleGroup = (numeroBase: string) => {
    setExpandedGroups(prev => {
      const newSet = new Set(prev)
      if (newSet.has(numeroBase)) {
        newSet.delete(numeroBase)
      } else {
        newSet.add(numeroBase)
      }
      return newSet
    })
  }

  // Separar grupos con un solo albarán de grupos con múltiples
  const gruposSimples = Object.entries(albaranesAgrupados).filter(([_, items]) => items.length === 1)
  const gruposMultiples = Object.entries(albaranesAgrupados).filter(([_, items]) => items.length > 1)

  // Separar albaranes simples (sin subalbaranes) de agrupados (con subalbaranes)
  const simpleAlbaranes = filteredAlbaranes.filter(albaran => !albaran.subalbaranes || albaran.subalbaranes.length === 0)
  const groupedAlbaranes = filteredAlbaranes.filter(albaran => albaran.subalbaranes && albaran.subalbaranes.length > 0)

  if (isLoading) {
    return <div className="text-center p-8 text-lg font-medium">Cargando albaranes...</div>
  }

  const renderGrupoMultiple = ([numeroBase, items]: [string, Albaran[]]) => {
                  const isExpanded = expandedGroups.has(numeroBase)
                  const primerAlbaran = items[0]
                  const cantidadLimpiezas = items.filter(a => infoServicio(a).clave === 'limpieza').length
                  const otrosExtras = items.filter(a => infoServicio(a).esExtra && infoServicio(a).clave !== 'limpieza').length
                  
                  return (
                    <React.Fragment key={numeroBase}>
                      {/* Fila del grupo (cabecera expandible) */}
                      <tr 
                        className="bg-blue-50 hover:bg-blue-100 cursor-pointer"
                        onClick={() => toggleGroup(numeroBase)}
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-card-foreground">
                          <div className="flex items-center gap-2">
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-blue-600" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-blue-600" />
                            )}
                            <span className="font-semibold text-blue-800">{numeroBase}</span>
                            <Badge variant="outline" className="ml-2 bg-blue-100 text-blue-700 border-blue-300">
                              {items.length} albaranes
                            </Badge>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex gap-1 flex-wrap">
                            <Badge className="bg-green-100 text-green-800 border-green-300 text-xs">📦 E</Badge>
                            <Badge className="bg-orange-100 text-orange-800 border-orange-300 text-xs">🔄 R</Badge>
                            {cantidadLimpiezas > 0 && (
                              <Badge className="bg-purple-100 text-purple-800 border-purple-300 text-xs">🧹 L×{cantidadLimpiezas}</Badge>
                            )}
                            {otrosExtras > 0 && (
                              <Badge className="bg-sky-100 text-sky-800 border-sky-300 text-xs">🔧 +{otrosExtras} servicios</Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-card-foreground">{primerAlbaran.cliente?.nombre}</div>
                          <div className="text-xs text-muted-foreground">{primerAlbaran.cliente?.email}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                          {primerAlbaran.fecha_entrega || "Sin fecha"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex gap-1">
                            {items.some(a => a.estado === 'pendiente') && (
                              <Badge variant="secondary" className="text-xs">Pendiente</Badge>
                            )}
                            {items.some(a => a.estado === 'entregado') && (
                              <Badge variant="default" className="text-xs">Entregado</Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <Badge
                            variant={items.every(a => a.firma_cliente) ? "default" : "secondary"}
                            className={items.every(a => a.firma_cliente) ? "bg-green-500" : "bg-yellow-500"}
                          >
                            {items.filter(a => a.firma_cliente).length}/{items.length} firmados
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleGroup(numeroBase)
                            }}
                          >
                            {isExpanded ? 'Colapsar' : 'Expandir'}
                          </Button>
                        </td>
                      </tr>
                      
                      {/* Filas expandidas (albaranes individuales del grupo) */}
                      {isExpanded && items.map((albaran) => (
                        <AlbaranRow 
                          key={albaran.id}
                          albaran={albaran}
                          isGroupChild={true}
                          expandedId={expandedId}
                          setExpandedId={setExpandedId}
                          detalles={detalles}
                          setDetalles={setDetalles}
                          handleSign={handleSign}
                          handleEdit={handleEdit}
                          getAlbaranDetalle={getAlbaranDetalle}
                        />
                      ))}
                    </React.Fragment>
                  )
                }

  const renderGrupoSimple = ([_, items]: [string, Albaran[]]) => {
                  const albaran = items[0]
                  return (
                    <AlbaranRow 
                      key={albaran.id}
                      albaran={albaran}
                      isGroupChild={false}
                      expandedId={expandedId}
                      setExpandedId={setExpandedId}
                      detalles={detalles}
                      setDetalles={setDetalles}
                      handleSign={handleSign}
                      handleEdit={handleEdit}
                      getAlbaranDetalle={getAlbaranDetalle}
                    />
                  )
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
                {/* Grupos múltiples (expandibles) */}
                {clientesAlbaranes.map((cg) => {
                  const abierto = clientesAbiertos[cg.clave] ?? (searchTerm.trim() !== "" || clientesAlbaranes.length <= 2)
                  const totalAlb = cg.multiples.reduce((n, [, it]) => n + it.length, 0) + cg.simples.length
                  return (
                    <React.Fragment key={cg.clave}>
                      <tr
                        className="bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                        onClick={() => setClientesAbiertos((m) => ({ ...m, [cg.clave]: !abierto }))}
                      >
                        <td colSpan={7} className="px-6 py-3">
                          <div className="flex flex-wrap items-center gap-3">
                            {abierto ? <ChevronDown className="h-4 w-4 text-indigo-700" /> : <ChevronRight className="h-4 w-4 text-indigo-700" />}
                            <span className="font-semibold text-indigo-900">{cg.nombre}</span>
                            {cg.email && <span className="text-xs text-muted-foreground">{cg.email}</span>}
                            <Badge variant="outline" className="bg-indigo-100 text-indigo-800 border-indigo-300">
                              {totalAlb} albaranes
                            </Badge>
                            <span className="ml-auto text-xs text-muted-foreground">
                              Último movimiento: {cg.ultimo ? new Date(cg.ultimo).toLocaleDateString("es-ES") : "—"}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {abierto && cg.multiples.map(renderGrupoMultiple)}
                      {abierto && cg.simples.map(renderGrupoSimple)}
                    </React.Fragment>
                  )
                })}
                
                {gruposMultiples.length === 0 && gruposSimples.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">
                      No se encontraron albaranes.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {totalGrupos > visibleGroups && (
              <div className="flex items-center justify-center gap-3 border-t p-4 text-sm text-muted-foreground">
                <span>
                  Mostrando {Math.min(visibleGroups, totalGrupos)} de {totalGrupos}
                </span>
                <Button variant="outline" size="sm" onClick={() => setVisibleGroups((v) => v + 50)}>
                  Mostrar más
                </Button>
              </div>
            )}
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

// Función helper para obtener badge de tipo
function getTipoBadge(tipo: string) {
  const tipoConfig: Record<string, { emoji: string; label: string; className: string }> = {
    entrega: { emoji: '📦', label: 'E', className: 'bg-green-100 text-green-800 border-green-300' },
    recogida: { emoji: '🔄', label: 'R', className: 'bg-orange-100 text-orange-800 border-orange-300' },
    limpieza: { emoji: '🧹', label: 'L', className: 'bg-purple-100 text-purple-800 border-purple-300' },
  }
  const config = tipoConfig[tipo] || { emoji: '📄', label: tipo, className: 'bg-gray-100 text-gray-800' }
  return config
}

// Componente para fila de albarán individual
function AlbaranRow({
  albaran,
  isGroupChild,
  expandedId,
  setExpandedId,
  detalles,
  setDetalles,
  handleSign,
  handleEdit,
  getAlbaranDetalle,
}: {
  albaran: Albaran
  isGroupChild: boolean
  expandedId: string | null
  setExpandedId: (id: string | null) => void
  detalles: Record<string, any>
  setDetalles: (fn: (d: Record<string, any>) => Record<string, any>) => void
  handleSign: (albaran: Albaran) => void
  handleEdit: (id: string) => void
  getAlbaranDetalle: (id: string) => Promise<any>
}) {
  const servicio = infoServicio(albaran)
  
  return (
    <tr className={isGroupChild ? "bg-gray-50/50" : ""}>
      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-card-foreground">
        <div className={isGroupChild ? "pl-6" : ""}>
          {albaran.numero_albaran}
        </div>
      </td>
      <td className="px-6 py-4 whitespace-nowrap">
        <Badge variant="outline" className={servicio.className}>
          {servicio.emoji} {servicio.detalle}
        </Badge>
        {(albaran as any).es_subalbaran && (
          <div className="mt-1 text-xs text-muted-foreground max-w-[260px] whitespace-normal">
            {(albaran as any).padre_numero ? `Servicio de ${(albaran as any).padre_numero}` : "Servicio extra"}
            {albaran.observaciones && !String(albaran.observaciones).toLowerCase().startsWith(servicio.detalle.toLowerCase()) ? ` · ${albaran.observaciones}` : ""}
          </div>
        )}
      </td>
      <td className="px-6 py-4 whitespace-nowrap">
        <div className="text-sm font-medium text-card-foreground">{albaran.cliente?.nombre}</div>
        <div className="text-xs text-muted-foreground">{albaran.cliente?.email}</div>
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
        {albaran.fecha_entrega || "Sin fecha"}
      </td>
      <td className="px-6 py-4 whitespace-nowrap">
        <Badge variant={statusColors[albaran.estado] || "outline"}>
          {statusLabels[albaran.estado] || albaran.estado}
        </Badge>
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm">
        <Badge
          variant={albaran.firma_cliente ? "default" : "secondary"}
          className={
            albaran.firma_cliente ? "bg-green-500 hover:bg-green-600" : "bg-red-500 hover:bg-red-600"
          }
        >
          {albaran.firma_cliente ? "✓ Firmado" : "Pendiente"}
        </Badge>
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium relative">
        <div style={{ position: 'relative', display: 'inline-block' }}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} style={{ minWidth: 180 }}>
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
                >
                  <Download className="mr-2 h-4 w-4" />
                  Ver PDF
                </a>
              </DropdownMenuItem>
              {albaran.firma_cliente && (
                <DropdownMenuItem asChild>
                  <a href={`/api/albaranes/${albaran.id}/informe-firma`} target="_blank" rel="noopener noreferrer">
                    <Signature className="mr-2 h-4 w-4" />
                    Informe de firma
                  </a>
                </DropdownMenuItem>
              )}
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
        </div>
      </td>
    </tr>
  )
}

function AlbaranDetalleCard({ detalle }: { detalle: any }) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("")

  useEffect(() => {
    async function genQR() {
      if (!detalle || detalle.firma_cliente) return
      try {
        const QRCode = (await import("qrcode")).default
        const signUrl = `${window.location.origin}/facturacion/albaran/firmar/${detalle.id}?t=${encodeURIComponent(detalle.token_firma || "")}`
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
          onClick={() => logger.log("[v0] Abriendo PDF del albarán:", albaran.id)}
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Ver PDF del albarán
        </a>
        {albaran.firma_cliente && (
          <a
            href={`/api/albaranes/${albaran.id}/informe-firma`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm text-primary hover:underline cursor-pointer"
          >
            Informe de evidencias de firma
          </a>
        )}
        {!firmaData && (
          <div className="flex items-center gap-3">
            {qrDataUrl && (
              <img src={qrDataUrl} alt="QR para firmar" className="h-24 w-24 bg-white p-1 rounded border" />
            )}
            <div className="text-xs">
              <div className="uppercase text-muted-foreground mb-1">Firmar desde móvil</div>
              <a
                href={`/facturacion/albaran/firmar/${albaran.id}?t=${encodeURIComponent(albaran.token_firma || "")}`}
                className="text-primary hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {typeof window !== "undefined"
                  ? `${window.location.origin}/facturacion/albaran/firmar/${albaran.id}?t=${encodeURIComponent(albaran.token_firma || "")}`
                  : `/facturacion/albaran/firmar/${albaran.id}?t=${encodeURIComponent(albaran.token_firma || "")}`}
              </a>
            </div>
            {/* Checkbox para enviar PDF por email */}
            <div className="ml-4 flex items-center gap-2">
              <input type="checkbox" id={`enviarEmail-${albaran.id}`} checked={false} onChange={() => {}} />
              <label htmlFor={`enviarEmail-${albaran.id}`} className="text-xs">Enviar PDF al cliente por email</label>
              {/* Aquí puedes añadir la lógica de envío real si lo deseas */}
            </div>
          </div>
        )}
      </div>
    </div>
  )}

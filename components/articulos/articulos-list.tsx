"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"
import { tarifaArticulo } from "@/lib/importes"

import { useState, useEffect, useCallback, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Edit, Trash2, Copy, Eye } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { getArticulos, deleteArticulo } from "@/app/actions/articulos-actions"
import { formatCurrency } from "@/lib/utils"
import { agruparPorFamilia } from "@/lib/familias"
import { FamiliaSeccion } from "@/components/articulos/familia-seccion"
import { GrupoArticulos } from "@/components/articulos/grupo-articulos"
import { agruparArticulosIguales } from "@/lib/agrupar-articulos"
import { BloqueUnidades } from "@/components/articulos/bloque-unidades"
import { UnificarArticulos } from "@/components/articulos/unificar-articulos"
import { buscarArticulosPorUnidad } from "@/app/actions/unificar-articulos-actions"
import { confirmar } from "@/lib/confirmar"

interface ArticulosListProps {
  searchQuery?: string
}

interface Articulo {
  id: string
  nombre: string
  codigo: string
  categoria: string
  descripcion?: string
  imagenes?: string[]
  precio_dia: number
  precios?: unknown
  stock_disponible: number
  stock_total: number
}

interface ArticuloAccionesProps {
  articulo: Articulo
  onEliminar: (id: string) => void
  onDuplicar: (articulo: Articulo) => void
}

function ArticuloAcciones({ articulo, onEliminar, onDuplicar }: ArticuloAccionesProps) {
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" className="h-8 w-8 p-0">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => router.push(`/articulos/${articulo.id}`)}>
          <Eye className="mr-2 h-4 w-4" />
          Ver detalles
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push(`/articulos/${articulo.id}/editar`)}>
          <Edit className="mr-2 h-4 w-4" />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDuplicar(articulo)}>
          <Copy className="mr-2 h-4 w-4" />
          Duplicar
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => onEliminar(articulo.id)}>
          <Trash2 className="mr-2 h-4 w-4" />
          Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const getImageUrl = (articulo: Articulo, width: number, height: number) => {
  if (articulo.imagenes?.[0]) {
    return articulo.imagenes[0]
  }
  // Usar un servicio como placeholder.com para imágenes de marcador de posición más limpias
  return `https://via.placeholder.com/${width}x${height}.png?text=${encodeURIComponent(articulo.nombre)}`
}

export function ArticulosList({ searchQuery = "" }: ArticulosListProps) {
  const router = useRouter()
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
  const [articulos, setArticulos] = useState<Articulo[]>([])
  const [loading, setLoading] = useState(true)
  // Familias desplegadas por el usuario (por defecto todas contraídas)
  const [desplegadas, setDesplegadas] = useState<Set<string>>(new Set())

  // Artículos con una unidad cuyo número coincide con lo buscado (p. ej. «31 01»)
  const [porUnidad, setPorUnidad] = useState<Set<string>>(new Set())
  useEffect(() => {
    setPorUnidad(new Set())
    if (!searchQuery.trim()) return
    let vigente = true
    const t = setTimeout(async () => {
      const ids = await buscarArticulosPorUnidad(searchQuery)
      if (vigente) setPorUnidad(new Set(ids))
    }, 300)
    return () => {
      vigente = false
      clearTimeout(t)
    }
  }, [searchQuery])

  const cargarArticulos = useCallback(async () => {
    logger.log("[ArticulosList] Iniciando carga de artículos...")
    setLoading(true)
    const result = await getArticulos()
    logger.log("[ArticulosList] Resultado:", result)
    if (result.success) {
      logger.log("[ArticulosList] Artículos cargados:", result.data.length)
      setArticulos(result.data)
    } else {
      console.error("[ArticulosList] Error cargando artículos:", (result as any).error)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    cargarArticulos()
  }, [cargarArticulos])

  // Recargar cuando la página vuelve a estar visible (después de editar en otra pestaña o volver de editar)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        cargarArticulos()
      }
    }
    
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [cargarArticulos])

  const handleEliminar = useCallback(async (id: string) => {
    if (await confirmar("¿Está seguro de eliminar este artículo?")) {
      logger.log("[ArticulosList] Intentando eliminar artículo:", id)
      const result = await deleteArticulo(id)
      logger.log("[ArticulosList] Resultado de eliminación:", result)
      
      if (result.success) {
        avisar("✅ Artículo eliminado correctamente")
        // Recargar toda la lista después de eliminar
        cargarArticulos()
      } else {
        avisar(`❌ Error al eliminar el artículo: ${result.error || 'Error desconocido'}`)
      }
    }
  }, [cargarArticulos])

  const handleDuplicar = useCallback((articulo: Articulo) => {
    const params = new URLSearchParams({
      codigo: `${articulo.codigo}-COPIA`,
      nombre: `${articulo.nombre} (Copia)`,
      categoria: articulo.categoria,
      descripcion: articulo.descripcion || "",
      precio_dia: articulo.precio_dia.toString(),
      stock_total: articulo.stock_total.toString(),
    })
    router.push(`/articulos/nuevo?${params.toString()}`)
  }, [router])

  const articulosFiltrados = articulos.filter((articulo) => {
    if (!searchQuery) return true
    const query = searchQuery.toLowerCase()
    return (
      porUnidad.has(articulo.id) ||
      articulo.nombre.toLowerCase().includes(query) ||
      articulo.codigo.toLowerCase().includes(query) ||
      (articulo.categoria || "").toLowerCase().includes(query) ||
      (articulo.descripcion?.toLowerCase() || "").includes(query)
    )
  })

  const familias = useMemo(
    () => agruparPorFamilia(articulosFiltrados, (a) => a.categoria, (a) => a.nombre),
    [articulosFiltrados],
  )
  // Al buscar se despliega todo para no ocultar resultados
  const estaAbierta = (clave: string) => !!searchQuery || desplegadas.has(clave)
  const alternarFamilia = (clave: string) =>
    setDesplegadas((prev) => {
      const n = new Set(prev)
      n.has(clave) ? n.delete(clave) : n.add(clave)
      return n
    })

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">Cargando artículos...</p>
        </div>
      </div>
    )
  }

  if (articulos.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <p className="text-gray-500 text-lg mb-4">No hay artículos disponibles</p>
          <Button onClick={() => router.push('/articulos/nuevo')}>Crear primer artículo</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm text-gray-500">
          Mostrando <span className="font-semibold text-gray-900">{articulosFiltrados.length}</span> de <span className="font-semibold text-gray-900">{articulos.length}</span> artículos
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <UnificarArticulos onHecho={cargarArticulos} />
          <Button variant="ghost" size="sm" onClick={() => setDesplegadas(new Set(familias.map((f) => f.clave)))}>
            Expandir todo
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDesplegadas(new Set())}>
            Contraer todo
          </Button>
          <Button variant={viewMode === "grid" ? "default" : "outline"} size="sm" className="rounded-lg px-4" onClick={() => setViewMode("grid")}> 
            Cuadrícula
          </Button>
          <Button variant={viewMode === "list" ? "default" : "outline"} size="sm" className="rounded-lg px-4" onClick={() => setViewMode("list")}> 
            Lista
          </Button>
        </div>
      </div>

      {familias.length === 0 && (
        <p className="py-8 text-center text-gray-500">Ningún artículo coincide con la búsqueda</p>
      )}

      {familias.map((familia) => {
        const disponibles = familia.articulos.reduce((sum, a) => sum + (a.stock_disponible || 0), 0)
        return (
          <FamiliaSeccion
            key={familia.clave}
            nombre={familia.nombre}
            total={familia.articulos.length}
            detalle={`${disponibles} uds. disponibles`}
            abierta={estaAbierta(familia.clave)}
            onToggle={() => alternarFamilia(familia.clave)}
          >
            {(() => {
              const grupos = agruparArticulosIguales(familia.articulos)
              const sueltos = grupos.filter((g) => g.miembros.length === 1).map((g) => g.miembros[0])
              const bloques = grupos.filter((g) => g.miembros.length > 1)
              return (
                <div className="space-y-6">
                  {bloques.map((g) => (
                    <GrupoArticulos key={g.clave} nombre={g.nombre} miembros={g.miembros} onCambio={cargarArticulos} />
                  ))}
                  {viewMode === "grid" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                      {sueltos.map((articulo) => (
                        <ArticuloGridItem key={articulo.id} articulo={articulo} onEliminar={handleEliminar} onDuplicar={handleDuplicar} onCambio={cargarArticulos} />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {sueltos.map((articulo) => (
                        <ArticuloListItem key={articulo.id} articulo={articulo} onEliminar={handleEliminar} onDuplicar={handleDuplicar} onCambio={cargarArticulos} />
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}
          </FamiliaSeccion>
        )
      })}
    </div>
  )
}

function ArticuloGridItem({ articulo, onEliminar, onDuplicar, onCambio }: { articulo: Articulo; onEliminar: (id: string) => void; onDuplicar: (articulo: Articulo) => void; onCambio: () => void }) {
  return (
    <Card className="hover:shadow-lg transition-shadow rounded-xl">
      <div className="aspect-square relative overflow-hidden">
        <Image src={getImageUrl(articulo, 400, 400)} alt={articulo.nombre} fill className="object-cover rounded-t-xl" />
        <div className="absolute top-2 right-2">
          <ArticuloAcciones articulo={articulo} onEliminar={onEliminar} onDuplicar={onDuplicar} />
        </div>
      </div>
      <CardContent className="p-5">
        <div className="space-y-2">
          <div className="flex items-start justify-between">
            <h3 className="font-semibold text-base leading-tight text-gray-900">{articulo.nombre} <span className="text-gray-500 font-normal">×{articulo.stock_total}</span></h3>
            <Badge variant="secondary" className="text-xs">
              {articulo.categoria}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 line-clamp-2">{articulo.descripcion}</p>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-blue-700">{formatCurrency(tarifaArticulo(articulo).precio_unitario)} {tarifaArticulo(articulo).unidad_facturacion}</span>
            <span className="text-gray-500">
              {articulo.stock_disponible}/{articulo.stock_total} disponibles
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Badge variant={articulo.stock_disponible > 0 ? "default" : "secondary"} className="text-xs">
              {articulo.stock_disponible > 0 ? "Disponible" : "Sin stock"}
            </Badge>
            <div className="flex-1 bg-gray-200 rounded-full h-2 ml-3">
              <div
                className="bg-blue-600 h-2 rounded-full"
                style={{
                  width: `${(articulo.stock_disponible / articulo.stock_total) * 100}%`,
                }}
              />
            </div>
          </div>
          <BloqueUnidades articuloId={articulo.id} stockTotal={articulo.stock_total} precioDia={articulo.precio_dia} categoria={articulo.categoria} onCambio={onCambio} />
        </div>
      </CardContent>
    </Card>
  )
}

function ArticuloListItem({ articulo, onEliminar, onDuplicar, onCambio }: { articulo: Articulo; onEliminar: (id: string) => void; onDuplicar: (articulo: Articulo) => void; onCambio: () => void }) {
  return (
    <Card className="rounded-xl shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 relative flex-shrink-0">
            <Image src={getImageUrl(articulo, 64, 64)} alt={articulo.nombre} fill className="object-cover rounded-lg" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{articulo.nombre} <span className="text-gray-500 font-normal">×{articulo.stock_total}</span></h3>
                <p className="text-sm text-gray-500">{articulo.descripcion}</p>
              </div>
              <ArticuloAcciones articulo={articulo} onEliminar={onEliminar} onDuplicar={onDuplicar} />
            </div>
            <div className="flex items-center gap-4 mt-2">
              <Badge variant="secondary">{articulo.categoria}</Badge>
              <span className="text-sm font-medium text-blue-700">{formatCurrency(tarifaArticulo(articulo).precio_unitario)} {tarifaArticulo(articulo).unidad_facturacion}</span>
              <span className="text-sm text-gray-500">
                {articulo.stock_disponible}/{articulo.stock_total} disponibles
              </span>
              <Badge variant={articulo.stock_disponible > 0 ? "default" : "secondary"}>
                {articulo.stock_disponible > 0 ? "Disponible" : "Sin stock"}
              </Badge>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <BloqueUnidades articuloId={articulo.id} stockTotal={articulo.stock_total} precioDia={articulo.precio_dia} categoria={articulo.categoria} onCambio={onCambio} />
        </div>
      </CardContent>
    </Card>
  )
}

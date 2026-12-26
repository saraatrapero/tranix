"use client"
import { avisar } from "@/lib/avisos"
import { logger } from "@/lib/logger"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { MapPin, User, Package, CreditCard, ArrowRight, ArrowLeft, Check, Search, X, Plus, Minus } from "lucide-react"
import { getArticulosParaSelector } from "@/app/actions/articulos-actions"
import { getClientes, createCliente } from "@/app/actions/clientes-actions"
import { createReserva } from "@/app/actions/reservas-actions"
import { createPedido } from "@/app/actions/pedidos-actions"
import { getAdminUsuarios } from "@/app/actions/admin-usuarios-actions"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { generarFechasLimpieza, ETIQUETA_FRECUENCIA, type FrecuenciaLimpieza } from "@/lib/limpieza-plan"
import { DireccionSearch } from "@/components/ui/direccion-search"
import { SelectorEntidadesModal } from "@/components/reservas/selector-entidades-modal"
import { VerificadorStockMultiple } from "@/components/stock/verificador-stock"
import { formatCurrency } from "@/lib/utils"
import { agruparPorFamilia } from "@/lib/familias"
import { FamiliaSeccion } from "@/components/articulos/familia-seccion"
import { calcularDistanciaEntrega } from "@/app/actions/distancia-actions"
import { cuotaIva, etiquetaIva, normalizarTipoIva } from "@/lib/iva"

const pasos = [
  { id: 1, nombre: "Paso principal", descripcion: "Selección de artículos y fechas", icono: Package },
  { id: 2, nombre: "Extras", descripcion: "Servicios adicionales", icono: Package },
  { id: 3, nombre: "Envío y entrega", descripcion: "Configuración de logística", icono: MapPin },
  { id: 4, nombre: "Datos de contacto", descripcion: "Información del cliente", icono: User },
  { id: 5, nombre: "Pagos", descripcion: "Método de pago y facturación", icono: CreditCard },
]

type Articulo = {
  id: string
  nombre: string
  precio_por_dia?: number
  cantidad_total: number
  categoria?: string
  codigo?: string
  precio_dia?: number
  stock_disponible?: number
}

type Cliente = {
  id: string
  apellido?: string
  nombre: string
  apellidos?: string
  email: string
  telefono?: string
  empresa?: string
  id_fiscal?: string
  calle?: string
  ciudad?: string
  codigo_postal?: string
  pais?: string
}

export function NuevaReservaForm({ tipo = "reserva" }: { tipo?: "reserva" | "pedido" }) {
  const router = useRouter()
  const volver = useVolver("/reservas")
  const [pasoActual, setPasoActual] = useState(1)
  const [articulosSeleccionados, setArticulosSeleccionados] = useState<
    Array<{
      id: string
      nombre: string
      codigo: string
      cantidad: number
      precio_unitario: number
      tipo_facturacion: string  // 'metro', 'hora', 'dia', 'diaCalendario', 'noche', 'evento', 'mes'
      unidad_facturacion: string  // Texto para mostrar: 'por día', 'por hora', etc.
      precios_disponibles?: any  // Objeto con todos los precios del artículo
      entidades_ids?: string[]  // IDs de entidades específicas asignadas
    }>
  >([])

  const [formData, setFormData] = useState({
    fechaInicio: "",
    fechaFin: "",
    clienteId: "",
    notas: "",
    nombre: "",
    apellido: "",
    email: "",
    telefono: "",
    empresa: "",
    idFiscal: "",
    nombreEvento: "",
  })
  
  const [direccionEvento, setDireccionEvento] = useState({
    calle: "",
    numero: "",
    codigoPostal: "",
    ciudad: "",
    provincia: "",
  })

  const [cantidadTemp, setCantidadTemp] = useState<{ [key: string]: number }>({})
  const [modalSelectorOpen, setModalSelectorOpen] = useState(false)
  const [articuloParaSelector, setArticuloParaSelector] = useState<any>(null)
  const [entidadesPorArticulo, setEntidadesPorArticulo] = useState<{ [key: string]: any[] }>({})
  const [todosDisponibles, setTodosDisponibles] = useState(false) // Empieza en false hasta verificar
  
  // Estado para los extras
  const [extras, setExtras] = useState({
    limpieza: { activo: false, cantidad: 1, precio: 0, frecuencia: "sin_definir" as FrecuenciaLimpieza, primera: "", fechas: [] as string[] },
    transporteIda: { activo: false, precio: 0 },
    transporteVuelta: { activo: false, precio: 0 },
  })

  // Estado para prevenir doble envío
  const [guardando, setGuardando] = useState(false)

  const siguientePaso = () => {
    logger.log("[NuevaReservaForm] Intentando siguiente paso. todosDisponibles:", todosDisponibles, "artículos:", articulosSeleccionados.length)
    if (pasoActual < pasos.length) {
      setPasoActual(pasoActual + 1)
    }
  }

  const pasoAnterior = () => {
    if (pasoActual > 1) {
      setPasoActual(pasoActual - 1)
    }
  }

  const confirmarSeleccionEntidades = (entidadesIds: string[], tipoFacturacionSeleccionado?: string) => {
    if (!articuloParaSelector) return

    // Obtener el precio por defecto (el primero activo)
    let precios = articuloParaSelector.precios || {}
    
    // Si precios viene como string, parsearlo
    if (typeof precios === 'string') {
      try {
        precios = JSON.parse(precios)
      } catch (e) {
        console.error('[Reservas] Error parseando precios:', e)
        precios = {}
      }
    }
    
    logger.log('[Reservas] Precios del artículo:', precios)
    logger.log('[Reservas] Tipo facturación seleccionado:', tipoFacturacionSeleccionado)
    
    // Usar el tipo de facturación seleccionado en el modal, o el primero activo
    let tipoFacturacion = tipoFacturacionSeleccionado || 'dia'
    let precioUnitario = 0
    
    if (tipoFacturacionSeleccionado && precios[tipoFacturacionSeleccionado]?.activo) {
      precioUnitario = precios[tipoFacturacionSeleccionado].valor
    } else {
      const precioActivo = Object.entries(precios).find(([_, config]: any) => config.activo && config.valor > 0)
      if (precioActivo) {
        tipoFacturacion = precioActivo[0]
        precioUnitario = (precioActivo[1] as any).valor
      } else {
        precioUnitario = articuloParaSelector.precio_dia || articuloParaSelector.precio_por_dia || articuloParaSelector.precio_alquiler || 0
      }
    }
    
    const unidadTexto: Record<string, string> = {
      metro: 'por metro',
      hora: 'por hora',
      dia: 'por día',
      diaCalendario: 'por día calendario',
      noche: 'por noche',
      evento: 'por evento',
      mes: 'por mes',
      finSemana: 'por fin de semana'
    }

    const existe = articulosSeleccionados.find((a) => a.id === articuloParaSelector.id)
    if (existe) {
      // Agregar más entidades al artículo existente
      setArticulosSeleccionados(
        articulosSeleccionados.map((a) =>
          a.id === articuloParaSelector.id
            ? {
                ...a,
                cantidad: a.cantidad + entidadesIds.length,
                entidades_ids: [...(a.entidades_ids || []), ...entidadesIds],
              }
            : a
        )
      )
    } else {
      // Agregar nuevo artículo con entidades seleccionadas
      setArticulosSeleccionados([
        ...articulosSeleccionados,
        {
          id: articuloParaSelector.id,
          nombre: articuloParaSelector.nombre,
          codigo: articuloParaSelector.codigo || "N/A",
          cantidad: entidadesIds.length,
          precio_unitario: precioUnitario,
          tipo_facturacion: tipoFacturacion,
          unidad_facturacion: unidadTexto[tipoFacturacion] || 'por día',
          precios_disponibles: precios,
          entidades_ids: entidadesIds,
        },
      ])
    }

    setArticuloParaSelector(null)
  }

  const crearReserva = async () => {
    // Prevenir doble envío
    if (guardando) {
      return
    }
    
    setGuardando(true)
    
    try {

      const direccionCompleta = direccionEvento 
        ? `${direccionEvento.calle || ''} ${direccionEvento.numero || ''}, ${direccionEvento.codigoPostal || ''} ${direccionEvento.ciudad || ''}, ${direccionEvento.provincia || ''}`.trim()
        : ''
      const nombreCompleto = `${formData.nombre} ${formData.apellido}`.trim()

      const dias = Math.max(
        1,
        Math.ceil(
          (new Date(formData.fechaFin).getTime() - new Date(formData.fechaInicio).getTime()) / (1000 * 60 * 60 * 24)
        )
      )
      // Para pedidos no se multiplica por días, solo para reservas
      const multiplicador = tipo === 'pedido' ? 1 : dias
      const total = articulosSeleccionados.reduce((sum, art) => sum + art.cantidad * art.precio_unitario * multiplicador, 0)

      const articulosMapeados = articulosSeleccionados.map((art) => ({
        articulo_id: art.id,
        nombre: art.nombre,
        cantidad: art.cantidad,
        precio_unitario: art.precio_unitario,
      }))

      if (articulosMapeados.length === 0) {
        avisar(`⚠️ No hay artículos seleccionados. Por favor, selecciona al menos un artículo antes de crear ${tipo === 'reserva' ? 'la reserva' : 'el pedido'}.`)
        setGuardando(false)
        return
      }

      // Construir array de extras
      const extrasArray = []
      
      // IDs fijos de los tipos de extras (del script SQL 24-simplificar-extras.sql)
      const TIPO_LIMPIEZA_ID = '11111111-1111-1111-1111-111111111111'
      const TIPO_TRANSPORTE_IDA_ID = '22222222-2222-2222-2222-222222222222'
      const TIPO_TRANSPORTE_VUELTA_ID = '33333333-3333-3333-3333-333333333333'
      
      if (extras.limpieza.activo && extras.limpieza.precio > 0) {
        const fechasLimpieza = generarFechasLimpieza(extras.limpieza.frecuencia, formData.fechaInicio, formData.fechaFin, extras.limpieza.primera, extras.limpieza.fechas)
        const cantidadLimpieza = extras.limpieza.frecuencia === "sin_definir" ? extras.limpieza.cantidad : fechasLimpieza.length
        if (cantidadLimpieza < 1) {
          avisar("⚠️ La frecuencia de limpieza elegida no genera ninguna limpieza en las fechas del pedido. Revisa la primera fecha o elige «Fecha concreta».")
          setGuardando(false)
          return
        }
        extrasArray.push({
          limpieza_frecuencia: extras.limpieza.frecuencia,
          limpieza_fechas: fechasLimpieza,
          tipo_extra_id: TIPO_LIMPIEZA_ID,
          nombre: 'Limpieza post-evento',
          descripcion: 'Servicio de limpieza después del evento',
          tipo_calculo: 'fijo' as const,
          precio_unitario: extras.limpieza.precio,
          cantidad: cantidadLimpieza,
        })
      }
      
      if (extras.transporteIda.activo && extras.transporteIda.precio > 0) {
        extrasArray.push({
          tipo_extra_id: TIPO_TRANSPORTE_IDA_ID,
          nombre: 'Transporte de ida',
          descripcion: 'Servicio de entrega de material',
          tipo_calculo: 'fijo' as const,
          precio_unitario: extras.transporteIda.precio,
          cantidad: 1,
        })
      }
      
      if (extras.transporteVuelta.activo && extras.transporteVuelta.precio > 0) {
        extrasArray.push({
          tipo_extra_id: TIPO_TRANSPORTE_VUELTA_ID,
          nombre: 'Transporte de vuelta',
          descripcion: 'Servicio de recogida de material',
          tipo_calculo: 'fijo' as const,
          precio_unitario: extras.transporteVuelta.precio,
          cantidad: 1,
        })
      }

      const datosComunes = {
        cliente_id: formData.clienteId,
        cliente_nombre: nombreCompleto,
        cliente_email: formData.email,
        cliente_telefono: formData.telefono,
        cliente_empresa: formData.empresa,
        cliente_nif: formData.idFiscal,
        fecha_inicio: formData.fechaInicio,
        fecha_fin: formData.fechaFin,
        nombre_evento: formData.nombreEvento,
        direccion_entrega: direccionCompleta,
        items: articulosSeleccionados.map((art) => ({
          articulo_id: art.id,
          articulo_codigo: art.codigo,
          articulo_nombre: art.nombre,
          cantidad: art.cantidad,
          precio_unitario: art.precio_unitario,
        })),
        extras: extrasArray,
        notas: formData.notas,
      }

      let resultado
      if (tipo === 'reserva') {
        resultado = await createReserva({
          ...datosComunes,
          dias_expiracion: 7, // 7 días para confirmar solo en reservas
        })
      } else {
        resultado = await createPedido({
          ...datosComunes,
          estado: 'confirmado', // Pedidos directos están confirmados
        })
      }

      if (resultado.success) {
        logger.log(`[v0] ${tipo} creado exitosamente:`, resultado.data)
        
        if (tipo === 'reserva') {
          avisar("✅ Reserva creada exitosamente. El cliente tiene 7 días para confirmarla.")
          volver()
        } else {
          avisar("✅ Pedido creado exitosamente.")
          router.push("/pedidos")
        }
      } else {
        console.error(`[v0] Error al crear ${tipo}:`, resultado.error)
        avisar(`Error al crear ${tipo === 'reserva' ? 'la reserva' : 'el pedido'}: ` + resultado.error)
        setGuardando(false)
      }
    } catch (error) {
      console.error(`[v0] Error al crear ${tipo}:`, error)
      avisar(`Error al crear ${tipo === 'reserva' ? 'la reserva' : 'el pedido'}`)
      setGuardando(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-10">
      <div className="w-full max-w-4xl mx-auto space-y-8">
        <div className="bg-white rounded-xl shadow-lg p-8">
          <div className="flex items-center justify-between mb-8">
            {pasos.map((paso, index) => (
              <div key={paso.id} className="flex items-center">
                <div className="flex items-center">
                  <div
                    className={`flex items-center justify-center w-10 h-10 rounded-full border-2 transition-colors duration-200 ${
                      paso.id < pasoActual
                        ? "bg-blue-500 border-blue-500 text-white"
                        : paso.id === pasoActual
                          ? "bg-primary border-primary text-primary-foreground"
                          : "bg-gray-100 border-gray-300 text-gray-400"
                    }`}
                  >
                    {paso.id < pasoActual ? <Check className="w-5 h-5" /> : <paso.icono className="w-5 h-5" />}
                  </div>
                  <div className="ml-3 hidden md:block">
                    <p
                      className={`text-sm font-semibold ${
                        paso.id <= pasoActual ? "text-gray-900" : "text-gray-400"
                      }`}
                    >
                      {paso.nombre}
                    </p>
                    <p className="text-xs text-gray-400">{paso.descripcion}</p>
                  </div>
                </div>
                {index < pasos.length - 1 && (
                  <ArrowRight className="w-5 h-5 text-gray-300 mx-4 hidden md:block" />
                )}
              </div>
            ))}
          </div>

          <div className="mt-6">
            {pasoActual === 1 && (
              <PasoPrincipal
                formData={formData}
                setFormData={setFormData}
                articulosSeleccionados={articulosSeleccionados}
                setArticulosSeleccionados={setArticulosSeleccionados}
                cantidadTemp={cantidadTemp}
                setCantidadTemp={setCantidadTemp}
                direccionEvento={direccionEvento}
                setDireccionEvento={setDireccionEvento}
                entidadesPorArticulo={entidadesPorArticulo}
                setEntidadesPorArticulo={setEntidadesPorArticulo}
                setArticuloParaSelector={setArticuloParaSelector}
                setModalSelectorOpen={setModalSelectorOpen}
                setTodosDisponibles={setTodosDisponibles}
              />
            )}
            {pasoActual === 2 && <PasoExtras extras={extras} setExtras={setExtras} fechaInicio={formData.fechaInicio} fechaFin={formData.fechaFin} />}
            {pasoActual === 3 && <PasoEnvioEntrega formData={formData} setFormData={setFormData} direccionEvento={direccionEvento} setDireccionEvento={setDireccionEvento} extras={extras} setExtras={setExtras} />}
            {pasoActual === 4 && <PasoDatosContacto formData={formData} setFormData={setFormData} />}
            {pasoActual === 5 && (
              <PasoPagos 
                formData={formData} 
                setFormData={setFormData} 
                articulosSeleccionados={articulosSeleccionados}
                extras={extras}
                tipo={tipo}
              />
            )}
          </div>

          <div className="flex justify-between items-center mt-8">
            <Button variant="outline" onClick={pasoAnterior} disabled={pasoActual === 1}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Anterior
            </Button>
            <div className="flex gap-2">
              <Button variant="outline">Guardar Borrador</Button>
              {pasoActual < pasos.length ? (
                <Button 
                  onClick={siguientePaso}
                  disabled={
                    pasoActual === 1 && (
                      articulosSeleccionados.length === 0 ||
                      !!(formData.fechaInicio && formData.fechaFin && !todosDisponibles)
                    )
                  }
                  title={pasoActual === 1 ? `Disponibilidad: ${todosDisponibles}, Artículos: ${articulosSeleccionados.length}` : ''}
                >
                  Siguiente
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              ) : (
                <Button 
                  onClick={crearReserva}
                  disabled={
                    guardando ||
                    articulosSeleccionados.length === 0 ||
                    !!(formData.fechaInicio && formData.fechaFin && !todosDisponibles)
                  }
                >
                  {guardando ? 'Guardando...' : (tipo === 'reserva' ? 'Crear Reserva' : 'Crear Pedido')}
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Modal de selección de entidades */}
        {articuloParaSelector && (
          <SelectorEntidadesModal
            open={modalSelectorOpen}
            onOpenChange={setModalSelectorOpen}
            articulo={articuloParaSelector}
            entidades={entidadesPorArticulo[articuloParaSelector.id] || []}
            cantidadSolicitada={articuloParaSelector.cantidadSolicitada || 1}
            onConfirmar={confirmarSeleccionEntidades}
          />
        )}
      </div>
    </div>
  )
}

function PasoPrincipal({
  formData,
  setFormData,
  articulosSeleccionados,
  setArticulosSeleccionados,
  cantidadTemp,
  setCantidadTemp,
  direccionEvento,
  setDireccionEvento,
  entidadesPorArticulo,
  setEntidadesPorArticulo,
  setArticuloParaSelector,
  setModalSelectorOpen,
  setTodosDisponibles,
}: {
  formData: any
  setFormData: any
  articulosSeleccionados: Array<{ id: string; nombre: string; codigo: string; cantidad: number; precio_unitario: number; tipo_facturacion: string; unidad_facturacion: string; precios_disponibles?: any; entidades_ids?: string[] }>
  setArticulosSeleccionados: any
  cantidadTemp: any
  setCantidadTemp: any
  direccionEvento: any
  setDireccionEvento: any
  entidadesPorArticulo: { [key: string]: any[] }
  setEntidadesPorArticulo: any
  setArticuloParaSelector: any
  setModalSelectorOpen: any
  setTodosDisponibles: any
}) {
  const [articulos, setArticulos] = useState<any[]>([])
  const [articulosFiltrados, setArticulosFiltrados] = useState<any[]>([])
  const [busqueda, setBusqueda] = useState("")
  const [cargando, setCargando] = useState(true)
  const [desplegadas, setDesplegadas] = useState<Set<string>>(new Set())

  useEffect(() => {
    cargarArticulos()
  }, [])

  useEffect(() => {
    if (busqueda.trim() === "") {
      setArticulosFiltrados(articulos)
    } else {
      const filtrados = articulos.filter(
        (art) =>
          art.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
          art.categoria?.toLowerCase().includes(busqueda.toLowerCase()) ||
          art.codigo?.toLowerCase().includes(busqueda.toLowerCase()),
      )
      setArticulosFiltrados(filtrados)
    }
  }, [busqueda, articulos])

  const cargarArticulos = async () => {
    logger.log("[v0] Cargando artículos...")
    setCargando(true)
    const resultado = await getArticulosParaSelector()
    logger.log("[v0] Resultado de getArticulosParaSelector:", resultado.success)
    if (resultado.success && resultado.data) {
      logger.log("[v0] Artículos cargados:", resultado.data.length)
      setArticulos(resultado.data)
      setArticulosFiltrados(resultado.data)
    } else {
      logger.log("[v0] Error cargando artículos:", (resultado as any).error)
    }
    setCargando(false)
  }

  const agregarArticulo = async (articulo: any, cantidad: number) => {
    if (cantidad <= 0) return

    // Cargar entidades del artículo si no están cargadas
    if (!entidadesPorArticulo[articulo.id]) {
      try {
        const response = await fetch(`/api/articulos/${articulo.id}/entidades`)
        if (response.ok) {
          const { data } = await response.json()
          setEntidadesPorArticulo((prev: any) => ({ ...prev, [articulo.id]: data || [] }))
        }
      } catch (error) {
        console.error("Error cargando entidades:", error)
      }
    }

    // Abrir modal para seleccionar entidades específicas
    setArticuloParaSelector({ ...articulo, cantidadSolicitada: cantidad })
    setModalSelectorOpen(true)
  }

  const quitarArticulo = (articuloId: string) => {
    setArticulosSeleccionados(articulosSeleccionados.filter((a) => a.id !== articuloId))
  }

  const actualizarCantidad = (articuloId: string, nuevaCantidad: number) => {
    if (nuevaCantidad <= 0) {
      quitarArticulo(articuloId)
    } else {
      setArticulosSeleccionados(
        articulosSeleccionados.map((a) => (a.id === articuloId ? { ...a, cantidad: nuevaCantidad } : a)),
      )
    }
  }

  const buscarCiudadPorCP = async (codigoPostal: string) => {
    if (codigoPostal.length === 5) {
      // Simple Spanish postal code lookup (you can expand this)
      const cpPrefixes: { [key: string]: { ciudad: string; pais: string } } = {
        "28": { ciudad: "Madrid", pais: "España" },
        "08": { ciudad: "Barcelona", pais: "España" },
        "41": { ciudad: "Sevilla", pais: "España" },
        "46": { ciudad: "Valencia", pais: "España" },
        "29": { ciudad: "Málaga", pais: "España" },
        "30": { ciudad: "Murcia", pais: "España" },
        "50": { ciudad: "Zaragoza", pais: "España" },
        "11": { ciudad: "Cádiz", pais: "España" },
        "03": { ciudad: "Alicante", pais: "España" },
        "48": { ciudad: "Bilbao", pais: "España" },
      }

      const prefix = codigoPostal.substring(0, 2)
      if (cpPrefixes[prefix]) {
        setFormData({
          ...formData,
          codigoPostal,
          ciudad: cpPrefixes[prefix].ciudad,
          pais: cpPrefixes[prefix].pais,
        })
      } else {
        setFormData({ ...formData, codigoPostal })
      }
    } else {
      setFormData({ ...formData, codigoPostal })
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Datos del Evento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nombre-evento">Nombre del Evento</Label>
            <Input
              id="nombre-evento"
              placeholder="Ej: Boda García-López, Feria de Abril, Cumpleaños 50..."
              value={formData.nombreEvento}
              onChange={(e) => setFormData({ ...formData, nombreEvento: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Nombre identificativo para buscar esta reserva fácilmente
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="fecha-inicio">Fecha de Inicio</Label>
              <Input
                id="fecha-inicio"
                type="date"
                value={formData.fechaInicio}
                onChange={(e) => {
                  const nuevaFechaInicio = e.target.value
                  setFormData({ ...formData, fechaInicio: nuevaFechaInicio })
                  
                  // Si fecha fin es anterior a la nueva fecha inicio, ajustarla
                  if (formData.fechaFin && formData.fechaFin < nuevaFechaInicio) {
                    setFormData({ ...formData, fechaInicio: nuevaFechaInicio, fechaFin: nuevaFechaInicio })
                  }
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fecha-fin">Fecha de Fin</Label>
              <Input
                id="fecha-fin"
                type="date"
                value={formData.fechaFin}
                min={formData.fechaInicio || undefined}
                onChange={(e) => setFormData({ ...formData, fechaFin: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Dirección del Evento</Label>
            <DireccionSearch
              value={direccionEvento}
              onChange={setDireccionEvento}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Selección de Artículos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar artículos por nombre, código o categoría..."
                className="pl-9"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>

            {articulosSeleccionados.length > 0 && (
              <div className="space-y-2 p-3 bg-muted rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-medium text-sm">Artículos Seleccionados ({articulosSeleccionados.length})</h4>
                  <Badge variant="secondary">
                    {articulosSeleccionados.reduce((sum, a) => sum + a.cantidad, 0)} unidades
                  </Badge>
                </div>
                {articulosSeleccionados.map((articulo) => (
                  <div key={articulo.id} className="flex flex-col gap-2 p-3 bg-background rounded border">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <p className="font-medium text-sm">{articulo.nombre}</p>
                        <p className="text-xs text-muted-foreground">Código: {articulo.codigo}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0"
                          onClick={() => actualizarCantidad(articulo.id, articulo.cantidad - 1)}
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-8 text-center font-medium">{articulo.cantidad}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 w-7 p-0"
                          onClick={() => actualizarCantidad(articulo.id, articulo.cantidad + 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-destructive"
                        onClick={() => quitarArticulo(articulo.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    </div>
                    
                    {/* Selector de tipo de facturación - solo si hay más de 1 opción activa */}
                    {(() => {
                      // Contar opciones de facturación activas
                      const preciosActivos = articulo.precios_disponibles 
                        ? Object.entries(articulo.precios_disponibles).filter(
                            ([_, config]: any) => config.activo && config.valor > 0
                          )
                        : []
                      
                      if (preciosActivos.length > 1) {
                        return (
                          <div className="flex items-center gap-2 text-xs">
                            <Label htmlFor={`tipo-facturacion-${articulo.id}`} className="text-xs whitespace-nowrap">
                              Facturar:
                            </Label>
                            <Select
                              value={articulo.tipo_facturacion}
                              onValueChange={(value) => {
                                const precioConfig = articulo.precios_disponibles[value]
                                if (precioConfig && precioConfig.activo) {
                                  const unidadTexto: Record<string, string> = {
                                    metro: 'por metro',
                                    hora: 'por hora',
                                    dia: 'por día',
                                    diaCalendario: 'por día calendario',
                                    noche: 'por noche',
                                    evento: 'por evento',
                                    mes: 'por mes',
                                    finSemana: 'por fin de semana'
                                  }
                                  setArticulosSeleccionados(
                                    articulosSeleccionados.map((a) =>
                                      a.id === articulo.id
                                        ? {
                                            ...a,
                                            tipo_facturacion: value,
                                            precio_unitario: precioConfig.valor,
                                            unidad_facturacion: unidadTexto[value] || 'por unidad'
                                          }
                                        : a
                                    )
                                  )
                                }
                              }}
                            >
                              <SelectTrigger id={`tipo-facturacion-${articulo.id}`} className="h-7 text-xs w-48">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {preciosActivos.map(([tipo, config]: any) => {
                                  const etiquetas: Record<string, string> = {
                                    metro: 'Por metro',
                                    hora: 'Por hora',
                                    dia: 'Por día',
                                    diaCalendario: 'Por día calendario',
                                    noche: 'Por noche',
                                    evento: 'Por evento',
                                    mes: 'Por mes',
                                    finSemana: 'Por fin de semana'
                                  }
                                  return (
                                    <SelectItem key={tipo} value={tipo}>
                                      {etiquetas[tipo] || tipo} - {formatCurrency(config.valor)}
                                    </SelectItem>
                                  )
                                })}
                              </SelectContent>
                            </Select>
                            <span className="text-muted-foreground ml-auto font-medium">
                              {formatCurrency(articulo.precio_unitario)} {articulo.unidad_facturacion}
                            </span>
                          </div>
                        )
                      } else {
                        // Solo 1 opción o ninguna, mostrar el precio sin selector
                        return (
                          <div className="text-xs text-muted-foreground">
                            {formatCurrency(articulo.precio_unitario)} {articulo.unidad_facturacion}
                          </div>
                        )
                      }
                    })()}
                  </div>
                ))}
              </div>
            )}

            {/* Verificador de disponibilidad en tiempo real */}
            {formData.fechaInicio && formData.fechaFin && articulosSeleccionados.length > 0 && (
              <div className="space-y-2">
                <VerificadorStockMultiple
                  items={articulosSeleccionados.map(art => ({
                    articulo_id: art.id,
                    articulo_nombre: art.nombre,
                    cantidad: art.cantidad
                  }))}
                  fechaInicio={formData.fechaInicio}
                  fechaFin={formData.fechaFin}
                  onDisponibilidadChange={setTodosDisponibles}
                />
              </div>
            )}

            <Separator />

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {cargando ? (
                <p className="text-center text-muted-foreground py-8">Cargando artículos...</p>
              ) : articulosFiltrados.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground mb-2">
                    {articulos.length === 0
                      ? "No hay artículos disponibles"
                      : "No se encontraron artículos con ese criterio"}
                  </p>
                  {busqueda && (
                    <Button variant="outline" size="sm" onClick={() => setBusqueda("")}>
                      Limpiar búsqueda
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Mostrando {articulosFiltrados.length} de {articulos.length} artículos
                  </p>
                  {agruparPorFamilia(articulosFiltrados, (a: any) => a.categoria, (a: any) => a.nombre).map((familia) => (
                  <FamiliaSeccion
                    key={familia.clave}
                    nombre={familia.nombre}
                    total={familia.articulos.length}
                    abierta={busqueda.trim() !== "" || desplegadas.has(familia.clave)}
                    onToggle={() =>
                      setDesplegadas((prev) => {
                        const n = new Set(prev)
                        n.has(familia.clave) ? n.delete(familia.clave) : n.add(familia.clave)
                        return n
                      })
                    }
                  >
                  {familia.articulos.map((articulo: any) => {
                    const seleccionado = articulosSeleccionados.find((a) => a.id === articulo.id)

                    return (
                      <div key={articulo.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex-1">
                          <p className="font-medium">{articulo.nombre}</p>
                          {/* Mostrar todos los precios activos del artículo */}
                          {(() => {
                            let precios = articulo.precios
                            if (typeof precios === 'string') {
                              try { precios = JSON.parse(precios) } catch (e) { precios = {} }
                            }
                            const preciosActivos = precios ? Object.entries(precios).filter(
                              ([_, config]: any) => config.activo && config.valor > 0
                            ) : []
                            
                            const etiquetas: Record<string, string> = {
                              metro: 'metro', hora: 'hora', dia: 'día', 
                              diaCalendario: 'día cal.', noche: 'noche', 
                              evento: 'evento', mes: 'mes', finSemana: 'fin de semana'
                            }
                            
                            if (preciosActivos.length > 0) {
                              return (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {preciosActivos.map(([tipo, config]: any) => (
                                    <Badge key={tipo} variant="outline" className="text-xs py-0">
                                      {formatCurrency(config.valor)}/{etiquetas[tipo] || tipo}
                                    </Badge>
                                  ))}
                                </div>
                              )
                            } else {
                              return (
                                <p className="text-sm text-muted-foreground">
                                  {formatCurrency(articulo.precio_por_dia || articulo.precio_dia || 0)}/día
                                </p>
                              )
                            }
                          })()}
                          <p className="text-xs text-muted-foreground mt-1">
                            {articulo.cantidad_total || articulo.stock_disponible || 0} disponibles
                            {seleccionado && ` (${seleccionado.cantidad} seleccionados)`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min="1"
                            max={articulo.cantidad_total || articulo.stock_disponible || 0}
                            className="w-20"
                            value={cantidadTemp[articulo.id] || 1}
                            onChange={(e) =>
                              setCantidadTemp({ ...cantidadTemp, [articulo.id]: Number.parseInt(e.target.value) || 1 })
                            }
                          />
                          <Button
                            size="sm"
                            onClick={() => {
                              agregarArticulo(articulo, cantidadTemp[articulo.id] || 1)
                              setCantidadTemp({ ...cantidadTemp, [articulo.id]: 1 })
                            }}
                          >
                            Agregar
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                  </FamiliaSeccion>
                  ))}
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function PasoExtras({ extras, setExtras, fechaInicio, fechaFin }: { extras: any; setExtras: any; fechaInicio?: string; fechaFin?: string }) {
  const lim = extras.limpieza
  const fechasCalculadas: string[] = generarFechasLimpieza(lim.frecuencia, fechaInicio || "", fechaFin || "", lim.primera, lim.fechas)
  const cantidadEfectiva: number = lim.frecuencia === "sin_definir" ? lim.cantidad : fechasCalculadas.length
  const setLim = (cambios: any) => setExtras({ ...extras, limpieza: { ...extras.limpieza, ...cambios } })
  const fmt = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Servicios Adicionales</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 1. Limpieza */}
        <div className="p-4 border rounded-lg space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="w-5 h-5"
                  checked={extras.limpieza.activo}
                  onChange={(e) =>
                    setExtras({
                      ...extras,
                      limpieza: { ...extras.limpieza, activo: e.target.checked },
                    })
                  }
                />
                <div>
                  <p className="font-medium">Limpieza</p>
                  <p className="text-sm text-muted-foreground">
                    Servicio de limpieza (precio y cantidad manual)
                  </p>
                </div>
              </div>
            </div>
          </div>

          {extras.limpieza.activo && (
            <div className="grid grid-cols-2 gap-4 pl-8">
              <div className="space-y-2 col-span-2 sm:col-span-1">
                <Label>¿Cuándo se hacen las limpiezas?</Label>
                <select
                  className="w-full h-10 rounded-md border bg-white px-3 text-sm"
                  value={lim.frecuencia}
                  onChange={(e) => setLim({ frecuencia: e.target.value as FrecuenciaLimpieza })}
                >
                  {(Object.keys(ETIQUETA_FRECUENCIA) as FrecuenciaLimpieza[]).map((k) => (
                    <option key={k} value={k}>{ETIQUETA_FRECUENCIA[k]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Precio por limpieza (€)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={lim.precio || ""}
                  onChange={(e) => setLim({ precio: parseFloat(e.target.value) || 0 })}
                />
              </div>

              {lim.frecuencia === "sin_definir" && (
                <div className="space-y-2">
                  <Label>Número de limpiezas</Label>
                  <Input type="number" min="1" value={lim.cantidad} onChange={(e) => setLim({ cantidad: parseInt(e.target.value) || 1 })} />
                  <p className="text-xs text-muted-foreground">Quedarán «sin fecha»; la pondrás en Servicios cuando se sepa.</p>
                </div>
              )}

              {(lim.frecuencia === "diaria" || lim.frecuencia === "semanal" || lim.frecuencia === "mensual") && (
                <div className="space-y-2">
                  <Label>Primera limpieza</Label>
                  <Input type="date" value={lim.primera || fechaInicio || ""} min={fechaInicio} max={fechaFin} onChange={(e) => setLim({ primera: e.target.value })} />
                  <p className="text-xs text-muted-foreground">Se repite hasta el fin del pedido{fechaFin ? ` (${fmt(fechaFin)})` : ""}.</p>
                </div>
              )}

              {lim.frecuencia === "fecha" && (
                <div className="space-y-2 col-span-2">
                  <Label>Fechas de limpieza (añade una o varias)</Label>
                  <Input
                    type="date"
                    onChange={(e) => {
                      const v = e.target.value
                      if (v && !lim.fechas.includes(v)) setLim({ fechas: [...lim.fechas, v].sort() })
                      e.target.value = ""
                    }}
                  />
                </div>
              )}

              {lim.frecuencia !== "sin_definir" && (
                <div className="col-span-2 space-y-1">
                  <p className="text-sm font-medium">{cantidadEfectiva} limpieza(s)</p>
                  <div className="flex flex-wrap gap-1">
                    {fechasCalculadas.slice(0, 40).map((f) => (
                      <span key={f} className="inline-flex items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-xs text-purple-800">
                        🧹 {fmt(f)}
                        {lim.frecuencia === "fecha" && (
                          <button type="button" aria-label="Quitar fecha" onClick={() => setLim({ fechas: lim.fechas.filter((x: string) => x !== f) })}>×</button>
                        )}
                      </span>
                    ))}
                    {fechasCalculadas.length > 40 && <span className="text-xs text-muted-foreground">… y {fechasCalculadas.length - 40} más</span>}
                    {fechasCalculadas.length === 0 && <span className="text-xs text-amber-700">Ninguna fecha todavía: revisa las fechas del pedido o la primera limpieza.</span>}
                  </div>
                </div>
              )}

              <div className="col-span-2 text-right">
                <p className="text-sm text-muted-foreground">
                  Subtotal ({cantidadEfectiva} × {formatCurrency(lim.precio || 0)}):{" "}
                  <span className="font-medium text-primary">{formatCurrency(cantidadEfectiva * (lim.precio || 0))}</span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 2. Transporte de ida */}
        <div className="p-4 border rounded-lg space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="w-5 h-5"
                  checked={extras.transporteIda.activo}
                  onChange={(e) =>
                    setExtras({
                      ...extras,
                      transporteIda: { ...extras.transporteIda, activo: e.target.checked },
                    })
                  }
                />
                <div>
                  <p className="font-medium">Transporte de ida</p>
                  <p className="text-sm text-muted-foreground">
                    Servicio de transporte al lugar del evento
                  </p>
                </div>
              </div>
            </div>
          </div>

          {extras.transporteIda.activo && (
            <div className="pl-8">
              <div className="space-y-2 max-w-xs">
                <Label>Precio del transporte (€)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={extras.transporteIda.precio || ""}
                  onChange={(e) =>
                    setExtras({
                      ...extras,
                      transporteIda: {
                        ...extras.transporteIda,
                        precio: parseFloat(e.target.value) || 0,
                      },
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>

        {/* 3. Transporte de vuelta */}
        <div className="p-4 border rounded-lg space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="w-5 h-5"
                  checked={extras.transporteVuelta.activo}
                  onChange={(e) =>
                    setExtras({
                      ...extras,
                      transporteVuelta: { ...extras.transporteVuelta, activo: e.target.checked },
                    })
                  }
                />
                <div>
                  <p className="font-medium">Transporte de vuelta</p>
                  <p className="text-sm text-muted-foreground">
                    Servicio de recogida después del evento
                  </p>
                </div>
              </div>
            </div>
          </div>

          {extras.transporteVuelta.activo && (
            <div className="pl-8">
              <div className="space-y-2 max-w-xs">
                <Label>Precio del transporte (€)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={extras.transporteVuelta.precio || ""}
                  onChange={(e) =>
                    setExtras({
                      ...extras,
                      transporteVuelta: {
                        ...extras.transporteVuelta,
                        precio: parseFloat(e.target.value) || 0,
                      },
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>

        {/* Resumen total de extras */}
        <div className="p-4 bg-muted rounded-lg">
          <div className="flex justify-between items-center">
            <p className="font-medium">Total extras:</p>
            <p className="text-lg font-bold text-primary">
              {formatCurrency(
                (extras.limpieza.activo
                  ? extras.limpieza.cantidad * extras.limpieza.precio
                  : 0) +
                (extras.transporteIda.activo ? extras.transporteIda.precio : 0) +
                (extras.transporteVuelta.activo ? extras.transporteVuelta.precio : 0)
              )}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function PasoEnvioEntrega({ 
  formData, 
  setFormData,
  direccionEvento,
  setDireccionEvento,
  extras,
  setExtras,
}: { 
  formData: any; 
  setFormData: any;
  direccionEvento: any;
  setDireccionEvento: any;
  extras?: any;
  setExtras?: any;
}) {
  const [medio, setMedio] = useState("")
  const [km, setKm] = useState("")
  const [calculando, setCalculando] = useState(false)
  const [info, setInfo] = useState("")
  const [errorKm, setErrorKm] = useState("")
  const [tarifa, setTarifa] = useState(0.5)
  const [manual, setManual] = useState(false)

  const direccionTxt = `${direccionEvento?.calle || ""} ${direccionEvento?.numero || ""}, ${direccionEvento?.codigoPostal || ""} ${direccionEvento?.ciudad || ""}, ${direccionEvento?.provincia || ""}`
    .replace(/\s+,/g, ",")
    .trim()
  const direccionLista = !!direccionEvento?.calle && (!!direccionEvento?.ciudad || !!direccionEvento?.codigoPostal)

  const aplicarCoste = (k: number, t: number) => {
    if (!setExtras || !extras || !(k > 0)) return
    const precio = Math.round(k * t * 100) / 100
    setExtras({
      ...extras,
      transporteIda: { activo: true, precio },
      transporteVuelta: { activo: true, precio },
    })
  }

  const calcular = async () => {
    setCalculando(true)
    setErrorKm("")
    const r = await calcularDistanciaEntrega(direccionTxt)
    setCalculando(false)
    if (!r.success || r.km == null) {
      setErrorKm(r.error || "No se pudo calcular")
      return
    }
    setKm(String(r.km))
    setManual(false)
    const t = r.tarifaKm || tarifa
    setTarifa(t)
    setInfo(
      `${r.metodo === "carretera" ? "Por carretera" : "Aproximada"} desde la sede de Tranix (Fuenlabrada)` +
        (r.minutos ? ` · ${r.minutos} min` : ""),
    )
    if (medio !== "cliente") aplicarCoste(r.km, t)
  }

  // Cálculo automático al completar la dirección (con una pequeña espera)
  useEffect(() => {
    if (!direccionLista || manual || medio === "cliente") return
    const h = setTimeout(calcular, 900)
    return () => clearTimeout(h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direccionTxt, medio])

  useEffect(() => {
    if (medio === "cliente") {
      setKm("0")
      setInfo("El cliente recoge en la sede: sin transporte")
      if (setExtras && extras) setExtras({ ...extras, transporteIda: { activo: false, precio: 0 }, transporteVuelta: { activo: false, precio: 0 } })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medio])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Configuración de Envío y Entrega</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="medio-transporte">Medio de Transporte</Label>
            <Select value={medio} onValueChange={setMedio}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar transporte" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="furgoneta">Furgoneta</SelectItem>
                <SelectItem value="camion">Camión</SelectItem>
                <SelectItem value="trailer">Tráiler</SelectItem>
                <SelectItem value="cliente">Cliente recoge</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="distancia">Distancia desde la sede (km)</Label>
            <div className="flex gap-2">
              <Input
                id="distancia"
                type="number"
                placeholder="Automática"
                value={km}
                onChange={(e) => {
                  setKm(e.target.value)
                  setManual(true)
                }}
                onBlur={() => manual && aplicarCoste(Number(km), tarifa)}
              />
              <Button type="button" variant="outline" onClick={calcular} disabled={!direccionLista || calculando}>
                {calculando ? "Calculando..." : "Recalcular"}
              </Button>
            </div>
            {!direccionLista && <p className="text-xs text-gray-500">Rellena la dirección de entrega (paso 1) y los km se calculan solos.</p>}
            {info && <p className="text-xs text-gray-600">{info}</p>}
            {errorKm && <p className="text-xs text-red-600">{errorKm}</p>}
            {Number(km) > 0 && medio !== "cliente" && (
              <p className="text-xs text-gray-600">
                Transporte sugerido: {km} km × {tarifa.toFixed(2)} €/km = {(Number(km) * tarifa).toFixed(2)} € por trayecto (ida y vuelta se añaden en Extras; puedes cambiarlos).
              </p>
            )}
          </div>
        </div>

        <Separator />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="font-medium">Horario de Entrega</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="hora-entrega-desde">Desde</Label>
                <Input id="hora-entrega-desde" type="time" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hora-entrega-hasta">Hasta</Label>
                <Input id="hora-entrega-hasta" type="time" />
              </div>
            </div>
          </div>
          <div className="space-y-4">
            <h3 className="font-medium">Horario de Recogida</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="hora-recogida-desde">Desde</Label>
                <Input id="hora-recogida-desde" type="time" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hora-recogida-hasta">Hasta</Label>
                <Input id="hora-recogida-hasta" type="time" />
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function PasoDatosContacto({ formData, setFormData }: { formData: any; setFormData: any }) {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [busquedaCliente, setBusquedaCliente] = useState("")
  const [clientesFiltrados, setClientesFiltrados] = useState<Cliente[]>([])
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false)
  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null)
  const [mostrarCrearCliente, setMostrarCrearCliente] = useState(false)
  const [creando, setCreando] = useState(false)
  const [nuevoCliente, setNuevoCliente] = useState({
    nombre: "",
    apellidos: "",
    email: "",
    telefono: "",
    empresa: "",
    nif: "",
    calle: "",
    codigo_postal: "",
    ciudad: "",
    pais: "España",
  })

  useEffect(() => {
    cargarClientes()
    // Si el usuario crea el cliente en otra pestaña, refrescamos al volver el foco
    const onFocus = () => cargarClientes()
    if (typeof window !== "undefined") {
      window.addEventListener("focus", onFocus)
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", onFocus)
      }
    }
  }, [])

  useEffect(() => {
    if (busquedaCliente.trim() === "") {
      setClientesFiltrados([])
      setMostrarCrearCliente(false)
    } else {
      const term = busquedaCliente.toLowerCase()
      const filtrados = clientes.filter((cliente) => {
        const ape = (cliente.apellido || cliente.apellidos || "").toLowerCase()
        return (
          cliente.nombre?.toLowerCase().includes(term) ||
          ape.includes(term) ||
          cliente.email?.toLowerCase().includes(term)
        )
      })
      setClientesFiltrados(filtrados)
      setMostrarCrearCliente(filtrados.length === 0 && busquedaCliente.length > 2)
    }
  }, [busquedaCliente, clientes])

  const cargarClientes = async () => {
    const resultado = await getClientes()
    if (resultado.success) {
      setClientes(resultado.data)
    }
  }

  const seleccionarCliente = (cliente: Cliente) => {
    setClienteSeleccionado(cliente)
    setBusquedaCliente(`${cliente.nombre} ${(cliente as any).apellidos || cliente.apellido || ""}`)
    setMostrarSugerencias(false)

    setFormData({
      ...formData,
      clienteId: cliente.id,
      tipoIva: normalizarTipoIva((cliente as any).tipo_iva),
      nombre: cliente.nombre,
      apellido: (cliente as any).apellidos || cliente.apellido || "",
      email: cliente.email,
      telefono: cliente.telefono || "",
      empresa: cliente.empresa || "",
      idFiscal: (cliente as any).id_fiscal || (cliente as any).nif || "",
      calle: cliente.calle || "",
      ciudad: cliente.ciudad || "",
      codigoPostal: cliente.codigo_postal || "",
      pais: cliente.pais || "España",
    })
  }

  const crearClienteInline = async () => {
    if (!nuevoCliente.nombre || !nuevoCliente.email || !nuevoCliente.telefono) {
      avisar("Nombre, email y teléfono son obligatorios")
      return
    }
    setCreando(true)
    try {
      const res = await createCliente({
        nombre: nuevoCliente.nombre,
        apellidos: nuevoCliente.apellidos,
        email: nuevoCliente.email,
        telefono: nuevoCliente.telefono,
        empresa: nuevoCliente.empresa,
        nif: nuevoCliente.nif,
        calle: nuevoCliente.calle,
        codigo_postal: nuevoCliente.codigo_postal,
        ciudad: nuevoCliente.ciudad,
        pais: nuevoCliente.pais,
      })
      if (res.success && res.data) {
        // Normalizar para nuestro tipo Cliente (apellidos -> apellido)
        const creado: Cliente = {
          id: res.data.id,
          nombre: res.data.nombre,
          apellido: res.data.apellidos || "",
          email: res.data.email,
          telefono: res.data.telefono || "",
          empresa: res.data.empresa || "",
          id_fiscal: res.data.nif || "",
          calle: res.data.calle || "",
          ciudad: res.data.ciudad || "",
          codigo_postal: res.data.codigo_postal || "",
          pais: res.data.pais || "España",
        }
        await cargarClientes()
        seleccionarCliente(creado)
        setMostrarCrearCliente(false)
        setNuevoCliente({ nombre: "", apellidos: "", email: "", telefono: "", empresa: "", nif: "", calle: "", codigo_postal: "", ciudad: "", pais: "España" })
      } else {
        avisar(res.error || "No se pudo crear el cliente")
      }
    } catch (e) {
      console.error(e)
      avisar("Error al crear el cliente")
    } finally {
      setCreando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos del Cliente</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 relative">
          <Label htmlFor="buscar-cliente">Buscar Cliente Existente</Label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="buscar-cliente"
              placeholder="Buscar por nombre, apellido o email..."
              className="pl-9"
              value={busquedaCliente}
              onChange={(e) => {
                setBusquedaCliente(e.target.value)
                setMostrarSugerencias(true)
              }}
              onFocus={() => setMostrarSugerencias(true)}
            />
          </div>

          {formData.clienteId && (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
              <span>
                ✓ Cliente seleccionado: <strong>{formData.nombre} {formData.apellido}</strong>
                {formData.email ? ` · ${formData.email}` : ""}
              </span>
              <button
                type="button"
                className="text-xs underline"
                onClick={() => {
                  setClienteSeleccionado(null)
                  setBusquedaCliente("")
                  setFormData({ ...formData, clienteId: "", tipoIva: 21 })
                }}
              >
                Cambiar
              </button>
            </div>
          )}

          {mostrarSugerencias && (clientesFiltrados.length > 0 || mostrarCrearCliente) && (
            <div className="absolute z-[99999] w-full mt-1 bg-white dark:bg-gray-950 border rounded-lg shadow-lg max-h-60 overflow-y-auto">
              {clientesFiltrados.map((cliente) => (
                <button
                  key={cliente.id}
                  type="button"
                  className="w-full text-left px-4 py-3 hover:bg-muted transition-colors border-b last:border-b-0"
                  onClick={() => seleccionarCliente(cliente)}
                >
                  <p className="font-medium">
                    {cliente.nombre} {(cliente as any).apellidos || cliente.apellido || ""}
                  </p>
                  <p className="text-sm text-muted-foreground">{cliente.email}</p>
                  {cliente.empresa && <p className="text-xs text-muted-foreground">{cliente.empresa}</p>}
                </button>
              ))}
              {!mostrarCrearCliente && (
                <div className="p-3 border-t bg-background/70">
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full justify-start"
                    onClick={() => {
                      // Prefill nombre/apellidos simples a partir de la búsqueda
                      const partes = busquedaCliente.trim().split(" ")
                      setNuevoCliente((prev: any) => ({
                        ...prev,
                        nombre: partes[0] || prev.nombre,
                        apellidos: partes.slice(1).join(" ") || prev.apellidos,
                      }))
                      setMostrarCrearCliente(true)
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" /> Crear nuevo cliente
                  </Button>
                </div>
              )}
              {mostrarCrearCliente && (
                <div className="p-4 space-y-3 border-t bg-primary/5">
                  <p className="font-medium text-primary flex items-center gap-2">
                    <Plus className="h-4 w-4" /> Crear nuevo cliente
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <Input placeholder="Nombre*" value={nuevoCliente.nombre} onChange={(e) => setNuevoCliente({ ...nuevoCliente, nombre: e.target.value })} />
                    <Input placeholder="Apellidos" value={nuevoCliente.apellidos} onChange={(e) => setNuevoCliente({ ...nuevoCliente, apellidos: e.target.value })} />
                    <Input placeholder="Email*" type="email" value={nuevoCliente.email} onChange={(e) => setNuevoCliente({ ...nuevoCliente, email: e.target.value })} />
                    <Input placeholder="Teléfono*" value={nuevoCliente.telefono} onChange={(e) => setNuevoCliente({ ...nuevoCliente, telefono: e.target.value })} />
                    <Input placeholder="Empresa" value={nuevoCliente.empresa} onChange={(e) => setNuevoCliente({ ...nuevoCliente, empresa: e.target.value })} />
                    <Input placeholder="NIF/CIF" value={nuevoCliente.nif} onChange={(e) => setNuevoCliente({ ...nuevoCliente, nif: e.target.value })} />
                    <Input placeholder="País" value={nuevoCliente.pais} onChange={(e) => setNuevoCliente({ ...nuevoCliente, pais: e.target.value })} />
                    <div className="md:col-span-2">
                      <DireccionSearch
                        value={{ calle: nuevoCliente.calle, numero: "", codigoPostal: nuevoCliente.codigo_postal, ciudad: nuevoCliente.ciudad, provincia: "" }}
                        onChange={(d) =>
                          setNuevoCliente({
                            ...nuevoCliente,
                            calle: `${d.calle || ""} ${d.numero || ""}`.trim(),
                            codigo_postal: d.codigoPostal,
                            ciudad: d.ciudad,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setMostrarCrearCliente(false)}>Cancelar</Button>
                    <Button type="button" onClick={crearClienteInline} disabled={creando}>{creando ? "Creando..." : "Crear y seleccionar"}</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <Separator />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="nombre">Nombre</Label>
            <Input
              id="nombre"
              placeholder="Nombre del cliente"
              value={formData.nombre || ""}
              onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="apellido">Apellido</Label>
            <Input
              id="apellido"
              placeholder="Apellidos del cliente"
              value={formData.apellido || ""}
              onChange={(e) => setFormData({ ...formData, apellido: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="empresa">Empresa</Label>
            <Input
              id="empresa"
              placeholder="Nombre de la empresa (opcional)"
              value={formData.empresa || ""}
              onChange={(e) => setFormData({ ...formData, empresa: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="id-fiscal">ID Fiscal</Label>
            <Input
              id="id-fiscal"
              placeholder="NIF/CIF"
              value={formData.idFiscal || ""}
              onChange={(e) => setFormData({ ...formData, idFiscal: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="telefono">Teléfono</Label>
            <Input
              id="telefono"
              placeholder="+34 666 123 456"
              value={formData.telefono || ""}
              onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Correo Electrónico</Label>
            <Input
              id="email"
              type="email"
              placeholder="cliente@email.com"
              value={formData.email || ""}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-4">
          <Label>Dirección del cliente</Label>
          <DireccionSearch
            value={{
              calle: formData.calle || "",
              numero: "",
              codigoPostal: formData.codigoPostal || "",
              ciudad: formData.ciudad || "",
              provincia: formData.provincia || "",
            }}
            onChange={(d) =>
              setFormData({
                ...formData,
                calle: `${d.calle || ""} ${d.numero || ""}`.trim(),
                codigoPostal: d.codigoPostal,
                ciudad: d.ciudad,
                provincia: d.provincia,
              })
            }
          />
          <div className="space-y-2 max-w-xs">
            <Label htmlFor="pais">País</Label>
            <Select
              value={formData.pais || "España"}
              onValueChange={(value) => setFormData({ ...formData, pais: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="España">España</SelectItem>
                <SelectItem value="Francia">Francia</SelectItem>
                <SelectItem value="Portugal">Portugal</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function PasoPagos({
  formData,
  setFormData,
  articulosSeleccionados,
  extras,
  tipo = "reserva",
}: {
  formData: any
  setFormData: any
  articulosSeleccionados: Array<{ id: string; nombre: string; cantidad: number; precio_unitario: number; tipo_facturacion?: string; unidad_facturacion?: string }>
  extras: {
    limpieza: { activo: boolean; cantidad: number; precio: number }
    transporteIda: { activo: boolean; precio: number }
    transporteVuelta: { activo: boolean; precio: number }
  }
  tipo?: "reserva" | "pedido"
}) {
  const dias =
    formData.fechaInicio && formData.fechaFin
      ? Math.max(
          1,
          Math.ceil(
            (new Date(formData.fechaFin).getTime() - new Date(formData.fechaInicio).getTime()) / (1000 * 60 * 60 * 24),
          ),
        )
      : 1

  // Calcular fines de semana entre las fechas
  const calcularFinesDeSemana = () => {
    if (!formData.fechaInicio || !formData.fechaFin) return 1
    let count = 0
    const start = new Date(formData.fechaInicio)
    const end = new Date(formData.fechaFin)
    const current = new Date(start)
    while (current <= end) {
      const day = current.getDay()
      if (day === 0 || day === 6) count++ // Domingo=0, Sábado=6
      current.setDate(current.getDate() + 1)
    }
    return Math.max(1, Math.ceil(count / 2)) // Cada fin de semana = 2 días
  }

  // Función para calcular el multiplicador según el tipo de facturación
  const getMultiplicadorPorTipo = (tipoFacturacion: string) => {
    if (tipo === 'pedido') return 1 // Pedidos no multiplican
    switch (tipoFacturacion) {
      case 'evento': return 1 // Precio fijo por evento
      case 'finSemana': return calcularFinesDeSemana() // Por fin de semana
      case 'mes': return Math.max(1, Math.ceil(dias / 30)) // Por mes
      case 'hora': return 1 // Las horas se especifican manualmente
      case 'metro': return 1 // Los metros se especifican en cantidad
      case 'dia':
      case 'diaCalendario':
      case 'noche':
      default:
        return dias // Multiplicar por días
    }
  }

  // Calcular subtotal respetando el tipo de facturación de cada artículo
  const subtotalArticulos = articulosSeleccionados.reduce((sum, art) => {
    const multiplicador = getMultiplicadorPorTipo(art.tipo_facturacion || "dia")
    return sum + art.cantidad * art.precio_unitario * multiplicador
  }, 0)
  
  // Calcular total de extras
  const totalExtras = 
    (extras.limpieza.activo ? extras.limpieza.cantidad * extras.limpieza.precio : 0) +
    (extras.transporteIda.activo ? extras.transporteIda.precio : 0) +
    (extras.transporteVuelta.activo ? extras.transporteVuelta.precio : 0)
  
  const subtotal = subtotalArticulos + totalExtras
  const tipoIva = normalizarTipoIva(formData.tipoIva)
  const iva = cuotaIva(subtotal, tipoIva)
  const total = subtotal + iva

  // Verificar si hay extras activos
  const hayExtras = extras.limpieza.activo || extras.transporteIda.activo || extras.transporteVuelta.activo

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Resumen del Pedido</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              {articulosSeleccionados.length === 0 && !hayExtras ? (
                <p className="text-sm text-muted-foreground text-center py-4">No hay artículos seleccionados</p>
              ) : (
                <>
                  {articulosSeleccionados.map((articulo) => {
                    const mult = getMultiplicadorPorTipo(articulo.tipo_facturacion || "dia")
                    const etiquetaMultiplicador = {
                      dia: `× ${dias} días`,
                      diaCalendario: `× ${dias} días`,
                      noche: `× ${dias} noches`,
                      evento: '(evento)',
                      finSemana: `× ${calcularFinesDeSemana()} fin(es) de semana`,
                      mes: `× ${Math.max(1, Math.ceil(dias / 30))} mes(es)`,
                      hora: '',
                      metro: ''
                    }
                    return (
                      <div key={articulo.id} className="flex justify-between text-sm">
                        <span>
                          {articulo.nombre} ({articulo.cantidad}x{tipo === 'reserva' && articulo.tipo_facturacion !== 'evento' ? ` ${etiquetaMultiplicador[articulo.tipo_facturacion as keyof typeof etiquetaMultiplicador] || ''}` : articulo.tipo_facturacion === 'evento' ? ' (evento)' : ''})
                        </span>
                        <span>{formatCurrency(articulo.cantidad * articulo.precio_unitario * mult)}</span>
                      </div>
                    )
                  })}
                  
                  {/* Servicios adicionales (extras) */}
                  {hayExtras && (
                    <>
                      <Separator />
                      <p className="text-sm font-medium text-muted-foreground">Servicios adicionales</p>
                      {extras.limpieza.activo && (
                        <div className="flex justify-between text-sm">
                          <span>Limpieza ({extras.limpieza.cantidad}x)</span>
                          <span>{formatCurrency(extras.limpieza.cantidad * extras.limpieza.precio)}</span>
                        </div>
                      )}
                      {extras.transporteIda.activo && (
                        <div className="flex justify-between text-sm">
                          <span>Transporte de ida</span>
                          <span>{formatCurrency(extras.transporteIda.precio)}</span>
                        </div>
                      )}
                      {extras.transporteVuelta.activo && (
                        <div className="flex justify-between text-sm">
                          <span>Transporte de vuelta</span>
                          <span>{formatCurrency(extras.transporteVuelta.precio)}</span>
                        </div>
                      )}
                    </>
                  )}
                  
                  <Separator />
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{etiquetaIva(tipoIva)}</span>
                    <span>{formatCurrency(iva)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between font-bold text-lg">
                    <span>Total</span>
                    <span>{formatCurrency(total)}</span>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Método de Pago</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <input type="radio" id="efectivo" name="pago" value="efectivo" />
                <Label htmlFor="efectivo">Efectivo</Label>
              </div>
              <div className="flex items-center space-x-2">
                <input type="radio" id="transferencia" name="pago" value="transferencia" />
                <Label htmlFor="transferencia">Transferencia Bancaria</Label>
              </div>
              <div className="flex items-center space-x-2">
                <input type="radio" id="tarjeta" name="pago" value="tarjeta" />
                <Label htmlFor="tarjeta">Tarjeta de Crédito</Label>
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              <Label htmlFor="notas">Notas del Pedido</Label>
              <Textarea
                id="notas"
                placeholder="Notas adicionales para este pedido..."
                rows={4}
                value={formData.notas || ""}
                onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

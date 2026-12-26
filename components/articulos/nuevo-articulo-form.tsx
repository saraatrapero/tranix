"use client"
import { logger } from "@/lib/logger"

import type React from "react"
import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { X, Plus, Minus, Camera, Eye, Star, Upload, AlertCircle } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { cn, formatCurrency } from "@/lib/utils"
import { createArticulo, updateArticulo } from "@/app/actions/articulos-actions"
import { uploadImage } from "@/app/actions/upload-actions"
import { getCategorias } from "@/app/actions/configuracion-actions"
import { useRouter } from "next/navigation"
import { useVolver } from "@/lib/use-volver"
import { toast } from "sonner"
import { BuscarImagenes } from "@/components/articulos/buscar-imagenes"
import { ProveedorCombobox } from "@/components/proveedor-combobox"
import { PostalCodeInput } from "@/components/postal-code-input"
import { DireccionAutocomplete } from "@/components/ui/direccion-autocomplete"
import { articuloSchema } from "@/lib/validations/articulo-schema"
import { z } from "zod"

interface ImageFile {
  file: File
  url: string
  name: string
  size: number
  uploaded?: boolean
  uploadedUrl?: string
}

interface ValidationErrors {
  nombre?: string
  categoria?: string
  cantidad?: string
  precios?: string
  general?: string
}

interface NuevoArticuloFormProps {
  articulo?: any
  isEditing?: boolean
}

export function NuevoArticuloForm({ articulo, isEditing = false }: NuevoArticuloFormProps) {
  const router = useRouter()
  const volver = useVolver("/articulos")
  const [isLoading, setIsLoading] = useState(false)
  const [uploadingImages, setUploadingImages] = useState(false)
  const [errors, setErrors] = useState<ValidationErrors>({})
  const [categorias, setCategorias] = useState<Array<{id: string, nombre: string, valor: string}>>([])
  const datosInicialCargados = useRef(false)

  const [nombre, setNombre] = useState(articulo?.nombre || "")
  const [categoria, setCategoria] = useState(articulo?.categoria || "")
  const [subtitulo, setSubtitulo] = useState(articulo?.subtitulo || "")
  const [descripcion, setDescripcion] = useState(articulo?.descripcion || "")

  const [imagenes, setImagenes] = useState<ImageFile[]>([])
  const [imagenPrincipal, setImagenPrincipal] = useState<number>(0)
  const [cantidad, setCantidad] = useState(articulo?.stock_total || articulo?.cantidad || 1)
  const [entidades, setEntidades] = useState<string[]>(articulo?.entidades || [])
  const [isDragging, setIsDragging] = useState(false)
  const [prefijo, setPrefijo] = useState(articulo?.prefijo || "ART")
  const [modoCodigos, setModoCodigos] = useState<"sucesivo" | "individual">("sucesivo")
  const [inicioCodigos, setInicioCodigos] = useState(1)
  const [costeCompra, setCosteCompra] = useState(articulo?.coste_compra || articulo?.costeCompra || 0)
  const [fechaCompra, setFechaCompra] = useState(articulo?.fecha_compra || articulo?.fechaCompra || "")
  const [proveedor, setProveedor] = useState(articulo?.proveedor_id || articulo?.proveedor || "")
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [direccion, setDireccion] = useState(articulo?.direccion || articulo?.calle || "")
  const [poblacion, setPoblacion] = useState(articulo?.poblacion || articulo?.ciudad || "")
  const [codigoPostal, setCodigoPostal] = useState(articulo?.codigo_postal || articulo?.codigoPostal || "")
  const [transporte, setTransporte] = useState(articulo?.transporte || "")
  const [horarioDesde, setHorarioDesde] = useState(articulo?.horario_desde || articulo?.horarioDesde || "")
  const [horarioHasta, setHorarioHasta] = useState(articulo?.horario_hasta || articulo?.horarioHasta || "")
  
  // Conceptos adicionales de compra
  const [conceptosCompra, setConceptosCompra] = useState<Array<{id: string, concepto: string, coste: number}>>(
    articulo?.conceptos_compra || []
  )

  const [precios, setPrecios] = useState<Record<string, { activo: boolean; valor: number }>>((articulo as any)?.precios || {
    metro: { activo: false, valor: 0 },
    hora: { activo: false, valor: 0 },
    dia: { activo: true, valor: articulo?.precio_dia || 0 },
    diaCalendario: { activo: false, valor: 0 },
    noche: { activo: false, valor: 0 },
    evento: { activo: false, valor: 0 },
    mes: { activo: false, valor: 0 },
  })

  // Actualizar todos los estados cuando cambia el artículo (importante para edición)
  // Solo se ejecuta UNA VEZ cuando se carga el artículo por primera vez
  useEffect(() => {
    if (isEditing && articulo && !datosInicialCargados.current) {
      datosInicialCargados.current = true
      
      setNombre(articulo.nombre || "")
      setCategoria(articulo.categoria || "")
      setSubtitulo(articulo.subtitulo || "")
      setDescripcion(articulo.descripcion || "")
      setCantidad(articulo.stock_total || articulo.cantidad || 1)
      setPrefijo(articulo.prefijo || "ART")
      setEntidades(articulo.entidades || [])
      
      // Datos de ubicación
      setDireccion(articulo.direccion || articulo.calle || "")
      setPoblacion(articulo.poblacion || articulo.ciudad || "")
      setCodigoPostal(articulo.codigo_postal || articulo.codigoPostal || "")
      setTransporte(articulo.transporte || "")
      setHorarioDesde(articulo.horario_desde || articulo.horarioDesde || "")
      setHorarioHasta(articulo.horario_hasta || articulo.horarioHasta || "")
      
      // Precios
      if (articulo.precios) {
        setPrecios(articulo.precios)
      } else if (articulo.precio_dia) {
        setPrecios({
          metro: { activo: false, valor: 0 },
          hora: { activo: false, valor: 0 },
          dia: { activo: true, valor: articulo.precio_dia },
          diaCalendario: { activo: false, valor: 0 },
          noche: { activo: false, valor: 0 },
          evento: { activo: false, valor: 0 },
          mes: { activo: false, valor: 0 },
        })
      }
    }
  }, [isEditing, articulo])

    // Cargar imágenes existentes cuando se está editando
  useEffect(() => {
    if (isEditing && articulo?.imagenes && Array.isArray(articulo.imagenes)) {
      const imagenesExistentes: ImageFile[] = articulo.imagenes.map((url: string, index: number) => ({
        file: null as any,
        url: url,
        name: `Imagen ${index + 1}`,
        size: 0,
        uploaded: true,
        uploadedUrl: url,
      }))
      setImagenes(imagenesExistentes)
    } else if (isEditing && articulo?.imagen_url) {
      // Si tiene el campo legacy imagen_url (singular)
      setImagenes([
        {
          file: null as any,
          url: articulo.imagen_url,
          name: "Imagen principal",
          size: 0,
          uploaded: true,
          uploadedUrl: articulo.imagen_url,
        },
      ])
    }
  }, [isEditing, articulo?.imagenes, articulo?.imagen_url])

  // Cargar categorías dinámicamente desde la BD
  useEffect(() => {
    const cargarCategorias = async () => {
      const result = await getCategorias()
      if (result.success && result.data) {
        setCategorias(result.data.filter((cat: any) => cat.activo))
      }
    }
    cargarCategorias()
  }, [])

  // Cargar datos de compra al editar
  useEffect(() => {
    if (isEditing && articulo) {
      logger.log('[Editar] Cargando datos de compra del artículo:', {
        coste_compra: articulo.coste_compra,
        fecha_compra: articulo.fecha_compra,
        conceptos_compra: articulo.conceptos_compra,
        coste_total: articulo.coste_total
      })
      
      // Cargar coste de compra
      if (articulo.coste_compra !== undefined && articulo.coste_compra !== null) {
        setCosteCompra(Number(articulo.coste_compra))
      }
      
      // Cargar fecha de compra
      if (articulo.fecha_compra) {
        setFechaCompra(articulo.fecha_compra)
      }
      
      // Cargar proveedor
      if (articulo.proveedor || articulo.proveedor_id) {
        setProveedor(articulo.proveedor || articulo.proveedor_id)
      }
      
      // Cargar conceptos de compra
      if (articulo.conceptos_compra) {
        // Si viene como string JSON, parsearlo
        let conceptos = articulo.conceptos_compra
        if (typeof conceptos === 'string') {
          try {
            conceptos = JSON.parse(conceptos)
          } catch (e) {
            console.error('[Editar] Error al parsear conceptos_compra:', e)
            conceptos = []
          }
        }
        
        // Verificar que sea un array válido
        if (Array.isArray(conceptos) && conceptos.length > 0) {
          logger.log('[Editar] Cargando conceptos de compra:', conceptos)
          setConceptosCompra(conceptos)
        }
      }
    }
  }, [isEditing, articulo])

  const validateForm = (): boolean => {
    const newErrors: ValidationErrors = {}

    try {
      articuloSchema.parse({
        nombre,
        categoria,
        subtitulo,
        descripcion,
        cantidad,
        costeCompra,
        fechaCompra,
        proveedor,
        precios,
        imagenes,
      })
      setErrors({})
      return true
    } catch (error) {
      if (error instanceof z.ZodError && error.errors) {
        error.errors.forEach((err) => {
          const path = err.path.join(".")
          if (path.startsWith("precios")) {
            newErrors.precios = err.message
          } else {
            newErrors[path as keyof ValidationErrors] = err.message
          }
        })
      } else {
        console.error("Error de validación:", error)
        newErrors.general = "Error al validar el formulario"
      }
      setErrors(newErrors)
      return false
    }
  }

  const generarCodigosUnicos = (cantidad: number, prefijo: string) => {
    const nuevasEntidades = []
    const desde = Math.max(0, Math.floor(inicioCodigos) || 1)
    const base = prefijo.trim()
    for (let i = 0; i < cantidad; i++) {
      const n = desde + i
      if (modoCodigos === "sucesivo") {
        // Texto + número correlativo (MESA-001, MESA-002...) con el separador "-"
        nuevasEntidades.push(`${base}-${String(n).padStart(3, "0")}`)
      } else {
        // Individual: se parte de huecos para escribir cada descripción a mano
        nuevasEntidades.push("")
      }
    }
    setEntidades(nuevasEntidades)
  }

  // En modo individual los campos se ajustan solos a la cantidad (conservando lo ya escrito)
  useEffect(() => {
    if (modoCodigos !== "individual" || isEditing) return
    setEntidades((prev) => {
      if (cantidad <= 1) return prev.length === 0 ? prev : []
      if (prev.length === cantidad) return prev
      return Array.from({ length: cantidad }, (_, i) => prev[i] ?? "")
    })
  }, [modoCodigos, cantidad, isEditing])

  const cambiarCodigo = (index: number, valor: string) =>
    setEntidades((prev) => prev.map((c, i) => (i === index ? valor : c)))

  /** Devuelve un mensaje de error si los códigos están vacíos o repetidos. */
  const errorCodigos = (): string | null => {
    if (entidades.length === 0) return null
    const limpios = entidades.map((c) => c.trim())
    if (limpios.some((c) => !c)) return "Hay unidades sin descripción/código. Rellénalas todas."
    const vistos = new Set<string>()
    for (const c of limpios) {
      const k = c.toLowerCase()
      if (vistos.has(k)) return `El código "${c}" está repetido. Cada unidad debe ser distinta.`
      vistos.add(k)
    }
    return null
  }

  const generarPrefijoAutomatico = (nombre: string) => {
    if (!nombre) return "ART"

    const palabras = nombre.toUpperCase().split(" ")
    if (palabras.length >= 2) {
      return palabras
        .slice(0, 2)
        .map((p) => p.substring(0, 2))
        .join("")
    }
    return palabras[0].substring(0, 3) || "ART"
  }

  const handleImageUpload = (files: FileList | null) => {
    if (!files) return

    const nuevasImagenes: ImageFile[] = []

    Array.from(files).forEach((file) => {
      if (file.type.startsWith("image/")) {
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`${file.name} excede el tamaño máximo de 10MB`)
          return
        }

        const url = URL.createObjectURL(file)
        nuevasImagenes.push({
          file,
          url,
          name: file.name,
          size: file.size,
          uploaded: false,
        })
      }
    })

    if (imagenes.length + nuevasImagenes.length > 10) {
      toast.error("Máximo 10 imágenes permitidas")
      return
    }

    setImagenes((prev) => [...prev, ...nuevasImagenes])

    if (imagenes.length === 0 && nuevasImagenes.length > 0) {
      setImagenPrincipal(0)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const files = e.dataTransfer.files
    handleImageUpload(files)
  }

  // Funciones para manejar conceptos de compra
  const agregarConceptoCompra = () => {
    const nuevoConcepto = {
      id: Date.now().toString(),
      concepto: "",
      coste: 0
    }
    setConceptosCompra([...conceptosCompra, nuevoConcepto])
  }

  const eliminarConceptoCompra = (id: string) => {
    setConceptosCompra(conceptosCompra.filter(c => c.id !== id))
  }

  const actualizarConceptoCompra = (id: string, campo: 'concepto' | 'coste', valor: string | number) => {
    setConceptosCompra(conceptosCompra.map(c => 
      c.id === id ? { ...c, [campo]: valor } : c
    ))
  }

  const calcularCostoTotal = () => {
    const costoBase = costeCompra || 0
    const costoConceptos = conceptosCompra.reduce((sum, c) => sum + (c.coste || 0), 0)
    return costoBase + costoConceptos
  }

  const eliminarImagen = (index: number) => {
    const imagenAEliminar = imagenes[index]
    URL.revokeObjectURL(imagenAEliminar.url)

    const nuevasImagenes = imagenes.filter((_, i) => i !== index)
    setImagenes(nuevasImagenes)

    if (imagenPrincipal === index) {
      setImagenPrincipal(0)
    } else if (imagenPrincipal > index) {
      setImagenPrincipal(imagenPrincipal - 1)
    }
  }

  const establecerImagenPrincipal = (index: number) => {
    setImagenPrincipal(index)
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes"
    const k = 1024
    const sizes = ["Bytes", "KB", "MB", "GB"]
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i]
  }

  const subirImagenes = async () => {
    // Separar imágenes ya subidas de las nuevas
    const imagenesYaSubidas = imagenes.filter((img) => img.uploaded && img.uploadedUrl)
    const imagenesNoSubidas = imagenes.filter((img) => !img.uploaded && img.file)
    
    logger.log('[subirImagenes] Ya subidas:', imagenesYaSubidas.length, 'Nuevas:', imagenesNoSubidas.length)
    
    // Si no hay imágenes nuevas, devolver solo las existentes
    if (imagenesNoSubidas.length === 0) {
      const urlsExistentes = imagenesYaSubidas.map(img => img.uploadedUrl as string)
      logger.log('[subirImagenes] Sin imágenes nuevas, devolviendo existentes:', urlsExistentes)
      return urlsExistentes
    }

    setUploadingImages(true)
    const urlsSubidas: string[] = []

    try {
      // Primero agregar las URLs de imágenes ya subidas (mantener orden)
      imagenesYaSubidas.forEach(img => {
        urlsSubidas.push(img.uploadedUrl!)
      })

      // Luego subir las nuevas
      for (const imagen of imagenesNoSubidas) {
        logger.log('[subirImagenes] Subiendo nueva imagen:', imagen.name)
        const formData = new FormData()
        formData.append("file", imagen.file)

        const result = await uploadImage(formData)
        if (result.success && result.url) {
          logger.log('[subirImagenes] Imagen subida exitosamente:', result.url)
          urlsSubidas.push(result.url)
          setImagenes((prev) =>
            prev.map((img) => (img.url === imagen.url ? { ...img, uploaded: true, uploadedUrl: result.url } : img)),
          )
        } else {
          console.error("[subirImagenes] Error subiendo imagen:", result.error)
          toast.error(`Error subiendo ${imagen.name}`)
        }
      }
      
      logger.log('[subirImagenes] Total URLs a guardar:', urlsSubidas)
    } finally {
      setUploadingImages(false)
    }

    return urlsSubidas
  }

  const handleCrearArticulo = async () => {
    logger.log("[v0] Validando formulario...")

    if (!validateForm()) {
      toast.error("Por favor, completa todos los campos requeridos correctamente")
      return
    }

    const errCodigos = errorCodigos()
    if (errCodigos) {
      toast.error(errCodigos)
      return
    }

    setIsLoading(true)

    try {
      let urlsImagenes: string[] = []
      if (imagenes.length > 0) {
        toast.info("Subiendo imágenes...")
        urlsImagenes = (await subirImagenes()).filter((u): u is string => !!u)

        if (imagenPrincipal > 0 && urlsImagenes.length > imagenPrincipal) {
          const principal = urlsImagenes[imagenPrincipal]
          urlsImagenes.splice(imagenPrincipal, 1)
          urlsImagenes.unshift(principal)
        }
      }

      const precioActivo = Object.entries(precios).find(([_, config]) => config.activo && config.valor > 0)
      const precioDia = precioActivo ? precioActivo[1].valor : 0

      const articuloData = {
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || subtitulo.trim(),
        categoria,
        precio_dia: precioDia,
        precios: precios, // NUEVO: Guardar objeto completo de precios
        cantidad_total: cantidad,
        estado: "disponible",
        imagen_url: urlsImagenes.length > 0 ? urlsImagenes[0] : (articulo?.imagen_url || ''),
        imagenes: urlsImagenes.length > 0 ? urlsImagenes : (articulo?.imagenes || []),
        coste_compra: costeCompra > 0 ? costeCompra : undefined,
        fecha_compra: fechaCompra || undefined,
        proveedor: proveedor || undefined,
        entidades: entidades.length > 0 ? entidades.map((c) => c.trim()) : undefined,
        prefijo: prefijo,
        conceptos_compra: conceptosCompra.length > 0 ? conceptosCompra : undefined,
        coste_total: calcularCostoTotal()
      }

      const result = isEditing && articulo?.id
        ? await updateArticulo(articulo.id, articuloData)
        : await createArticulo(articuloData)

      if (result.success) {
        logger.log(`[v0] Artículo ${isEditing ? 'actualizado' : 'creado'} exitosamente:`, result.data)

        if (entidades.length > 0 && !isEditing) {
          toast.success(`${nombre} creado con ${entidades.length} unidades individuales`)
        } else {
          toast.success(`${nombre} ha sido ${isEditing ? 'actualizado' : 'creado'} exitosamente`)
        }

        // Pequeño delay para mostrar el toast antes de navegar
        setTimeout(() => {
          window.location.href = "/articulos"
        }, 800)
      } else {
        throw new Error(result.error || `Error al ${isEditing ? 'actualizar' : 'crear'} artículo`)
      }
    } catch (error) {
      console.error(`[v0] Error al ${isEditing ? 'actualizar' : 'crear'} artículo:`, error)
      toast.error(`No se pudo ${isEditing ? 'actualizar' : 'crear'} el artículo. Por favor, intenta de nuevo.`)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      {Object.keys(errors).length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>Por favor, corrige los errores en el formulario antes de continuar.</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="general" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="compra">Compra</TabsTrigger>
          <TabsTrigger value="precios">Precios</TabsTrigger>
          <TabsTrigger value="cantidades">Cantidades</TabsTrigger>
          <TabsTrigger value="ubicacion">Ubicación</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Información General</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="nombre">
                    Nombre del Artículo <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="nombre"
                    placeholder="Ej: Mesa Redonda 150cm"
                    value={nombre}
                    onChange={(e) => {
                      setNombre(e.target.value)
                      const nuevoPrefijo = generarPrefijoAutomatico(e.target.value)
                      setPrefijo(nuevoPrefijo)
                      if (errors.nombre) {
                        setErrors({ ...errors, nombre: undefined })
                      }
                    }}
                    className={cn(errors.nombre && "border-destructive")}
                    required
                  />
                  {errors.nombre && <p className="text-sm text-destructive">{errors.nombre}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="categoria">
                    Categoría <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={categoria}
                    onValueChange={(value) => {
                      setCategoria(value)
                      if (errors.categoria) {
                        setErrors({ ...errors, categoria: undefined })
                      }
                    }}
                    required
                  >
                    <SelectTrigger className={cn(errors.categoria && "border-destructive")}>
                      <SelectValue placeholder="Seleccionar categoría" />
                    </SelectTrigger>
                    <SelectContent>
                      {categorias.length > 0 ? (
                        categorias.map((cat) => (
                          <SelectItem key={cat.id} value={cat.valor}>
                            {cat.nombre}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="sin_categoria" disabled>
                          No hay categorías disponibles
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                  {errors.categoria && <p className="text-sm text-destructive">{errors.categoria}</p>}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="subtitulo">Subtítulo</Label>
                <Input
                  id="subtitulo"
                  placeholder="Descripción breve del artículo"
                  value={subtitulo}
                  onChange={(e) => setSubtitulo(e.target.value)}
                  maxLength={300}
                />
                <p className="text-xs text-muted-foreground">{subtitulo.length}/300 caracteres</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="descripcion">Descripción</Label>
                <Textarea
                  id="descripcion"
                  placeholder="Descripción detallada del artículo..."
                  rows={4}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  maxLength={1000}
                />
                <p className="text-xs text-muted-foreground">{descripcion.length}/1000 caracteres</p>
              </div>

              <div className="space-y-4">
                <Label>Imágenes del Artículo</Label>

                <div
                  className={cn(
                    "border-2 border-dashed rounded-lg p-8 transition-colors",
                    isDragging
                      ? "border-primary bg-primary/5"
                      : "border-muted-foreground/25 hover:border-muted-foreground/50",
                  )}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <div className="text-center">
                    <div className="mx-auto h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                      <Camera className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <div className="space-y-2">
                      <p className="text-lg font-medium">
                        {isDragging ? "Suelta las imágenes aquí" : "Arrastra imágenes aquí"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        o{" "}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-primary hover:underline font-medium"
                        >
                          selecciona archivos
                        </button>
                      </p>
                      <p className="text-xs text-muted-foreground">PNG, JPG, GIF hasta 10MB • Máximo 10 imágenes</p>
                      <div className="pt-2">
                        <BuscarImagenes
                          consultaInicial={nombre}
                          onElegida={(url) => {
                            if (imagenes.length >= 10) return toast.error("Máximo 10 imágenes permitidas")
                            setImagenes((prev) => [
                              ...prev,
                              { file: null as any, url, name: "Imagen de stock", size: 0, uploaded: true, uploadedUrl: url },
                            ])
                          }}
                        />
                      </div>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="sr-only"
                      multiple
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e.target.files)}
                    />
                  </div>
                </div>

                {imagenes.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">
                        {imagenes.length} imagen{imagenes.length !== 1 ? "es" : ""} cargada
                        {imagenes.length !== 1 ? "s" : ""}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isLoading || imagenes.length >= 10}
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Agregar más
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {imagenes.map((imagen, index) => (
                        <div key={index} className="relative group">
                          <div className="aspect-square relative overflow-hidden rounded-lg border-2 border-muted hover:border-primary/50 transition-colors">
                            <img
                              src={imagen.url || "/placeholder.svg"}
                              alt={imagen.name}
                              className="w-full h-full object-cover"
                            />

                            {imagen.uploaded && (
                              <div className="absolute top-2 right-2 bg-green-500 rounded-full p-1">
                                <Upload className="w-3 h-3 text-white" />
                              </div>
                            )}

                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button size="sm" variant="secondary" className="h-8 w-8 p-0">
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                </DialogTrigger>
                                <DialogContent className="max-w-3xl">
                                  <img
                                    src={imagen.url || "/placeholder.svg"}
                                    alt={imagen.name}
                                    className="w-full h-auto max-h-[70vh] object-contain"
                                  />
                                </DialogContent>
                              </Dialog>

                              <Button
                                size="sm"
                                variant={imagenPrincipal === index ? "default" : "secondary"}
                                className="h-8 w-8 p-0"
                                onClick={() => establecerImagenPrincipal(index)}
                              >
                                <Star className="h-4 w-4" />
                              </Button>

                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-8 w-8 p-0"
                                onClick={() => eliminarImagen(index)}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>

                            {imagenPrincipal === index && (
                              <Badge className="absolute top-2 left-2 text-xs bg-primary">
                                <Star className="w-3 h-3 mr-1" />
                                Principal
                              </Badge>
                            )}
                          </div>

                          <div className="mt-2 space-y-1">
                            <p className="text-xs font-medium truncate" title={imagen.name}>
                              {imagen.name}
                            </p>
                            <p className="text-xs text-muted-foreground">{formatFileSize(imagen.size)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="compra" className="space-y-6 overflow-visible">
          <Card>
            <CardHeader>
              <CardTitle>Información de Compra</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 overflow-visible">{/* Total de Compra */}
              <div className="p-4 bg-blue-50 dark:bg-blue-950 rounded-lg border-2 border-blue-200 dark:border-blue-800">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-blue-900 dark:text-blue-100">Coste Total de Compra</span>
                  <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {formatCurrency(calcularCostoTotal())}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="coste-compra">Coste Base de Compra (€)</Label>
                  <Input
                    id="coste-compra"
                    type="number"
                    step="0.01"
                    min="0"
                    value={costeCompra}
                    onChange={(e) => setCosteCompra(Number.parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fecha-compra">Fecha de Compra</Label>
                  <Input
                    id="fecha-compra"
                    type="date"
                    value={fechaCompra}
                    onChange={(e) => setFechaCompra(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="proveedor">Proveedor</Label>
                <ProveedorCombobox value={proveedor} onValueChange={setProveedor} />
              </div>

              {/* Conceptos Adicionales de Compra */}
              <div className="space-y-3 pt-4 border-t">
                <div className="flex justify-between items-center">
                  <Label className="text-base">Conceptos Adicionales</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={agregarConceptoCompra}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Agregar Concepto
                  </Button>
                </div>

                {conceptosCompra.length > 0 && (
                  <div className="space-y-2">
                    {conceptosCompra.map((concepto) => (
                      <div key={concepto.id} className="flex gap-2 items-start p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                        <div className="flex-1 space-y-2">
                          <Input
                            placeholder="Concepto (ej: transporte, instalación...)"
                            value={concepto.concepto}
                            onChange={(e) => actualizarConceptoCompra(concepto.id, 'concepto', e.target.value)}
                          />
                        </div>
                        <div className="w-32">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={concepto.coste || ''}
                            onChange={(e) => actualizarConceptoCompra(concepto.id, 'coste', Number.parseFloat(e.target.value) || 0)}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => eliminarConceptoCompra(concepto.id)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    
                    <div className="flex justify-end items-center gap-2 pt-2 text-sm font-medium">
                      <span className="text-muted-foreground">Subtotal conceptos:</span>
                      <span className="text-blue-600 dark:text-blue-400">
                        {formatCurrency(conceptosCompra.reduce((sum, c) => sum + (c.coste || 0), 0))}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4">
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Amortización Actual</p>
                    <p className="text-2xl font-bold text-green-600">€0.00</p>
                    <p className="text-xs text-muted-foreground">0 alquileres</p>
                  </div>
                </Card>
                <Card className="p-4">
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Rentabilidad</p>
                    <p className="text-2xl font-bold text-blue-600">0%</p>
                    <p className="text-xs text-muted-foreground">Coste recuperado</p>
                  </div>
                </Card>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="precios" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>
                Configuración de Precios <span className="text-destructive">*</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {errors.precios && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{errors.precios}</AlertDescription>
                </Alert>
              )}

              {Object.entries(precios).map(([tipo, config]) => (
                <div key={tipo} className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center space-x-3">
                    <Switch
                      checked={config.activo}
                      onCheckedChange={(checked) => {
                        setPrecios({
                          ...precios,
                          [tipo]: { ...config, activo: checked },
                        })
                        if (errors.precios) {
                          setErrors({ ...errors, precios: undefined })
                        }
                      }}
                    />
                    <div>
                      <Label className="text-sm font-medium">
                        Por {tipo === "diaCalendario" ? "Día Calendario" : tipo === "evento" ? "Evento" : tipo === "mes" ? "Mes" : tipo}
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        {tipo === "metro" && "Precio por metro lineal o cuadrado"}
                        {tipo === "hora" && "Precio por hora de alquiler"}
                        {tipo === "dia" && "Precio por día (24 horas)"}
                        {tipo === "diaCalendario" && "Precio por día calendario"}
                        {tipo === "noche" && "Precio por noche"}
                        {tipo === "evento" && "Precio por evento o alquiler único"}
                        {tipo === "mes" && "Precio por mes (30 días)"}
                      </p>
                    </div>
                  </div>
                  {config.activo && (
                    <div className="flex items-center space-x-2">
                      <span className="text-sm">€</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={config.valor || 0}
                        onChange={(e) => {
                          const nuevoValor = e.target.value === '' ? 0 : Number.parseFloat(e.target.value)
                          setPrecios({
                            ...precios,
                            [tipo]: { ...config, valor: nuevoValor },
                          })
                          if (errors.precios) {
                            setErrors({ ...errors, precios: undefined })
                          }
                        }}
                        className="w-24"
                        placeholder="0.00"
                      />
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cantidades" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Gestión de Cantidades</CardTitle>
              <p className="text-sm text-muted-foreground">
                Genera códigos únicos para cada unidad y realiza un seguimiento individual de rentabilidad
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cantidad">
                    Cantidad Total <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex items-center space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCantidad(Math.max(1, cantidad - 1))
                        if (errors.cantidad) {
                          setErrors({ ...errors, cantidad: undefined })
                        }
                      }}
                      disabled={isLoading}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <Input
                      id="cantidad"
                      type="number"
                      min="1"
                      max="1000"
                      value={cantidad}
                      onChange={(e) => {
                        setCantidad(Number.parseInt(e.target.value) || 1)
                        if (errors.cantidad) {
                          setErrors({ ...errors, cantidad: undefined })
                        }
                      }}
                      className={cn("text-center", errors.cantidad && "border-destructive")}
                      required
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCantidad(cantidad + 1)
                        if (errors.cantidad) {
                          setErrors({ ...errors, cantidad: undefined })
                        }
                      }}
                      disabled={isLoading}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  {errors.cantidad && <p className="text-sm text-destructive">{errors.cantidad}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Descripción de las unidades</Label>
                  <Select value={modoCodigos} onValueChange={(v) => { setModoCodigos(v as "sucesivo" | "individual"); setEntidades(v === "individual" && !isEditing && cantidad > 1 ? Array.from({ length: cantidad }, () => "") : []) }}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sucesivo">Sucesiva (texto + número)</SelectItem>
                      <SelectItem value="individual">Individual (una a una)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {modoCodigos === "sucesivo"
                      ? "Un texto común y un número que sube en cada unidad"
                      : "Aparece un campo por unidad para escribir su nombre, sin numeración automática"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {modoCodigos === "sucesivo" && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="prefijo">Texto base</Label>
                      <Input
                        id="prefijo"
                        value={prefijo}
                        onChange={(e) => setPrefijo(e.target.value.toUpperCase())}
                        placeholder="Ej: MESA"
                        maxLength={30}
                      />
                      <p className="text-xs text-muted-foreground">Se propone a partir del nombre, pero puedes cambiarlo</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="inicio-codigos">Empezar en el número</Label>
                      <Input
                        id="inicio-codigos"
                        type="number"
                        min={0}
                        value={inicioCodigos}
                        onChange={(e) => setInicioCodigos(Number.parseInt(e.target.value) || 0)}
                      />
                    </div>
                  </>
                )}
                {modoCodigos === "sucesivo" && (
                  <div className="flex items-end">
                    <Button
                      type="button"
                      onClick={() => generarCodigosUnicos(cantidad, prefijo)}
                      className="w-full"
                      disabled={isLoading}
                    >
                      Generar sucesión
                    </Button>
                  </div>
                )}
              </div>

              {entidades.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Unidades ({entidades.length})</Label>
                    <Badge variant="outline" className="text-xs">
                      Cada unidad se puede alquilar y rastrear individualmente
                    </Badge>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto p-4 border rounded-lg bg-muted/50">
                    {entidades.map((codigo, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <span className="w-8 shrink-0 text-right text-xs text-muted-foreground">{index + 1}</span>
                        <Input
                          value={codigo}
                          onChange={(e) => cambiarCodigo(index, e.target.value)}
                          placeholder="Descripción de la unidad"
                          maxLength={50}
                          className="h-8"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Puedes retocar cualquiera aunque sea sucesiva. Deben ser distintas entre sí.
                  </p>
                </div>
              )}

              {modoCodigos === "sucesivo" && entidades.length === 0 && cantidad > 1 && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Genera códigos únicos para crear {cantidad} entidades individuales y poder rastrear la rentabilidad
                    de cada unidad
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ubicacion" className="space-y-6 overflow-visible">
          <Card>
            <CardHeader>
              <CardTitle>Ubicación de Servicio</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 overflow-visible">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="direccion">Dirección</Label>
                  <Input
                    id="direccion"
                    placeholder="Calle y número"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="codigo-postal">Código Postal</Label>
                  <PostalCodeInput
                    value={codigoPostal}
                    onChange={setCodigoPostal}
                    onCityChange={(city) => {
                      setPoblacion(city)
                      if (city) {
                        toast.success(`Población actualizada: ${city}`)
                      }
                    }}
                  />
                </div>
              </div>

              {poblacion && (
                <div className="space-y-2">
                  <Label htmlFor="poblacion">Población</Label>
                  <Input id="poblacion" value={poblacion} onChange={(e) => setPoblacion(e.target.value)} />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="transporte">Medio de Transporte</Label>
                  <Select value={transporte} onValueChange={setTransporte}>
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
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="horario-desde">Horario Desde</Label>
                  <Input
                    id="horario-desde"
                    type="time"
                    value={horarioDesde}
                    onChange={(e) => setHorarioDesde(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="horario-hasta">Horario Hasta</Label>
                  <Input
                    id="horario-hasta"
                    type="time"
                    value={horarioHasta}
                    onChange={(e) => setHorarioHasta(e.target.value)}
                  />
                </div>
              </div>

              {/* Dirección autocompletada */}
              {/*
              <div className="space-y-2">
                <Label>Dirección completa</Label>
                <DireccionAutocomplete
                  value={direccion}
                  onChange={setDireccion}
                  onSelect={(data) => {
                    setDireccion(data.display_name)
                    setCiudad(data.ciudad)
                    setCodigoPostal(data.codigo_postal)
                    setPais(data.pais)
                  }}
                  placeholder="Buscar dirección..."
                />
              </div>
              */}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="flex justify-end space-x-4">
        <Button variant="outline" onClick={() => volver()} disabled={isLoading}>
          Cancelar
        </Button>
        <Button variant="outline" disabled={isLoading}>
          Guardar como Borrador
        </Button>
        <Button onClick={handleCrearArticulo} disabled={isLoading || uploadingImages}>
          {isLoading ? "Creando..." : uploadingImages ? "Subiendo imágenes..." : "Crear Artículo"}
        </Button>
      </div>
    </div>
  )
}

"use client"

import { useState, useEffect, useRef } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, MapPin, Search } from "lucide-react"
import { buscarDireccionesApi, completarDireccionApi, type DireccionSugerida } from "@/lib/geocoding-client"

interface DireccionData {
  calle: string
  numero: string
  codigoPostal: string
  ciudad: string
  provincia: string
}

interface DireccionSearchProps {
  value: DireccionData
  onChange: (data: DireccionData) => void
  disabled?: boolean
}

export function DireccionSearch({ value, onChange, disabled }: DireccionSearchProps) {
  const [busqueda, setBusqueda] = useState("")
  const [loading, setLoading] = useState(false)
  const [sugerencias, setSugerencias] = useState<DireccionSugerida[]>([])
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const timeoutRef = useRef<NodeJS.Timeout | undefined>(undefined)
  const saltarBusqueda = useRef(false)

  // Cerrar sugerencias al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setMostrarSugerencias(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // Buscar direcciones con debounce
  useEffect(() => {
    if (saltarBusqueda.current) {
      saltarBusqueda.current = false
      return
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
    }

    if (!busqueda || busqueda.length < 3) {
      setSugerencias([])
      setMostrarSugerencias(false)
      return
    }

    timeoutRef.current = setTimeout(async () => {
      await buscarDirecciones(busqueda)
    }, 500)

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [busqueda])

  const buscarDirecciones = async (query: string) => {
    setLoading(true)
    // Vía /api/geocode (servidor): CartoCiudad -> Photon. El navegador no llama a servicios externos.
    const data = await buscarDireccionesApi(query)
    setSugerencias(data)
    setMostrarSugerencias(data.length > 0)
    setLoading(false)
  }

  const seleccionarDireccion = async (sugerida: DireccionSugerida) => {
    const resultado = await completarDireccionApi(sugerida)
    const calle = resultado.road || ""
    const numero = resultado.house_number || ""
    const codigoPostal = resultado.postcode || ""
    const ciudad = resultado.city || ""
    const provincia = resultado.province || ""

    // Actualizar todos los campos
    onChange({
      calle,
      numero,
      codigoPostal,
      ciudad,
      provincia,
    })

    // Actualizar el campo de búsqueda con la dirección completa
    const direccionCompleta = [
      calle,
      numero,
      codigoPostal,
      ciudad,
      provincia,
    ]
      .filter(Boolean)
      .join(", ")
    
    saltarBusqueda.current = true
    setBusqueda(direccionCompleta)
    setMostrarSugerencias(false)
    setSugerencias([])
  }

  return (
    <div className="space-y-4" ref={wrapperRef}>
      {/* Campo de búsqueda */}
      <div className="space-y-2">
        <Label htmlFor="busqueda-direccion">
          Buscar Dirección
        </Label>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            id="busqueda-direccion"
            placeholder="Ej: Calle Gran Vía 28, Madrid"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            disabled={disabled}
            className="pl-9"
            autoComplete="off"
          />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>
        
        {/* Mensaje de ayuda */}
        {busqueda.length > 0 && busqueda.length < 3 && (
          <p className="text-xs text-muted-foreground">Escribe al menos 3 caracteres para buscar...</p>
        )}
        
        {/* Sin resultados */}
        {busqueda.length >= 3 && !loading && sugerencias.length === 0 && !mostrarSugerencias && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            No se encontraron direcciones. Intenta con otra búsqueda o completa los campos manualmente.
          </p>
        )}

        {/* Sugerencias */}
        {mostrarSugerencias && sugerencias.length > 0 && (
          <div className="relative z-[99999]">
            <div className="absolute z-[99999] w-full mt-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-md shadow-lg max-h-[300px] overflow-auto">{sugerencias.map((resultado, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => seleccionarDireccion(resultado)}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-start gap-2 border-b last:border-b-0 transition-colors"
                >
                  <MapPin className="h-4 w-4 mt-1 flex-shrink-0 text-blue-600 dark:text-blue-400" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {[resultado.road, resultado.house_number]
                        .filter(Boolean)
                        .join(" ")}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {[resultado.postcode, resultado.city, resultado.province]
                        .filter(Boolean)
                        .join(", ")}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Campos individuales (editables) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="calle">Calle</Label>
          <Input
            id="calle"
            placeholder="Nombre de la calle"
            value={value.calle}
            onChange={(e) => onChange({ ...value, calle: e.target.value })}
            disabled={disabled}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="numero">Número</Label>
          <Input
            id="numero"
            placeholder="Nº"
            value={value.numero}
            onChange={(e) => onChange({ ...value, numero: e.target.value })}
            disabled={disabled}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="codigoPostal">Código Postal</Label>
          <Input
            id="codigoPostal"
            placeholder="28001"
            maxLength={5}
            value={value.codigoPostal}
            onChange={(e) => onChange({ ...value, codigoPostal: e.target.value })}
            disabled={disabled}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="ciudad">Ciudad/Municipio</Label>
          <Input
            id="ciudad"
            placeholder="Ciudad"
            value={value.ciudad}
            onChange={(e) => onChange({ ...value, ciudad: e.target.value })}
            disabled={disabled}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="provincia">Provincia</Label>
          <Input
            id="provincia"
            placeholder="Provincia"
            value={value.provincia}
            onChange={(e) => onChange({ ...value, provincia: e.target.value })}
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  )
}

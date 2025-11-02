"use client"

import { useState, useEffect, useRef } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, MapPin, Search } from "lucide-react"
import { cn } from "@/lib/utils"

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

interface NominatimResult {
  display_name: string
  address: {
    road?: string
    pedestrian?: string
    street?: string
    house_number?: string
    postcode?: string
    city?: string
    town?: string
    village?: string
    municipality?: string
    state?: string
    province?: string
  }
  lat: string
  lon: string
}

export function DireccionSearch({ value, onChange, disabled }: DireccionSearchProps) {
  const [busqueda, setBusqueda] = useState("")
  const [loading, setLoading] = useState(false)
  const [sugerencias, setSugerencias] = useState<NominatimResult[]>([])
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const timeoutRef = useRef<NodeJS.Timeout>()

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
    try {
      // Usar CartoCiudad API (oficial del IGN de España)
      const url = `https://www.cartociudad.es/geocoder/api/geocoder/candidatesJsonp?` +
        `q=${encodeURIComponent(query)}&` +
        `limit=10&` +
        `no_process=false&` +
        `countrycode=esp`

      const response = await fetch(url)

      if (!response.ok) {
        console.error("Error HTTP:", response.status)
        setSugerencias([])
        setMostrarSugerencias(false)
        return
      }

      const text = await response.text()
      
      if (!text || text.trim() === "") {
        console.warn("Respuesta vacía")
        setSugerencias([])
        setMostrarSugerencias(false)
        return
      }

      // CartoCiudad devuelve JSONP, necesitamos extraer el JSON
      let data: any
      try {
        // CartoCiudad devuelve: jsonp_callback_123({...})
        // Necesitamos extraer solo el contenido entre paréntesis
        let jsonText = text.trim()
        
        // Si empieza con un nombre de función seguido de paréntesis, extraer el JSON
        if (jsonText.includes('(') && jsonText.includes(')')) {
          const startIdx = jsonText.indexOf('(')
          const endIdx = jsonText.lastIndexOf(')')
          if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
            jsonText = jsonText.substring(startIdx + 1, endIdx)
          }
        }
        
        data = JSON.parse(jsonText)
      } catch (error) {
        console.error("Error al parsear JSON:", error)
        console.log("Texto recibido:", text.substring(0, 200))
        setSugerencias([])
        setMostrarSugerencias(false)
        return
      }

      // CartoCiudad devuelve un objeto con resultados
      const resultados = data?.candidates || []
      
      if (!Array.isArray(resultados) || resultados.length === 0) {
        setSugerencias([])
        setMostrarSugerencias(false)
        return
      }

      // Convertir formato CartoCiudad a nuestro formato
      const resultadosFormateados = resultados.map((item: any) => ({
        display_name: item.address || "",
        address: {
          road: item.tip_via || item.type || "",
          house_number: item.portalNumber?.toString() || "",
          postcode: item.postalCode || "",
          city: item.muni || "",
          town: item.muni || "",
          village: item.muni || "",
          municipality: item.muni || "",
          province: item.province || "",
          state: item.province || "",
        },
        lat: item.lat?.toString() || "",
        lon: item.lng?.toString() || "",
      }))

      setSugerencias(resultadosFormateados)
      setMostrarSugerencias(true)
    } catch (error) {
      console.error("Error al buscar direcciones:", error)
      setSugerencias([])
      setMostrarSugerencias(false)
    } finally {
      setLoading(false)
    }
  }

  const seleccionarDireccion = (resultado: NominatimResult) => {
    const address = resultado.address

    // Extraer componentes de la dirección
    const calle = address.road || address.pedestrian || address.street || ""
    const numero = address.house_number || ""
    const codigoPostal = address.postcode || ""
    const ciudad = address.city || address.town || address.village || address.municipality || ""
    const provincia = address.province || address.state || ""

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
          />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>

        {/* Sugerencias */}
        {mostrarSugerencias && sugerencias.length > 0 && (
          <div className="relative">
            <div className="absolute z-50 w-full mt-1 bg-white border rounded-md shadow-lg max-h-[300px] overflow-auto">
              {sugerencias.map((resultado, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => seleccionarDireccion(resultado)}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 flex items-start gap-2 border-b last:border-b-0"
                >
                  <MapPin className="h-4 w-4 mt-1 flex-shrink-0 text-blue-600" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {[
                        resultado.address.road || resultado.address.pedestrian || resultado.address.street,
                        resultado.address.house_number,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {[
                        resultado.address.postcode,
                        resultado.address.city || resultado.address.town || resultado.address.village,
                        resultado.address.province || resultado.address.state,
                      ]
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

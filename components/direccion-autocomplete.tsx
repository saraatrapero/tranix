"use client"

import { useState, useEffect, useRef } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, MapPin } from "lucide-react"
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { 
  GEOCODING_CONFIG, 
  buildCartoCiudadSearchUrl,
  buildNominatimSearchUrl, 
  buildPostalCodeUrl, 
  getNominatimHeaders,
  isValidSpanishPostalCode,
  parseCartoCiudadResult,
  type ParsedAddress
} from "@/lib/geocoding-config"

interface DireccionData {
  calle: string
  codigoPostal: string
  municipio: string
  provincia: string
}

interface DireccionAutocompleteProps {
  value: DireccionData
  onChange: (data: DireccionData) => void
  disabled?: boolean
}

interface NominatimResult {
  display_name: string
  address: {
    road?: string
    house_number?: string
    postcode?: string
    city?: string
    town?: string
    village?: string
    municipality?: string
    state?: string
    province?: string
  }
}

export function DireccionAutocomplete({ value, onChange, disabled }: DireccionAutocompleteProps) {
  const [loading, setLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<ParsedAddress[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [cpLoading, setCpLoading] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  // Cerrar sugerencias al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // Buscar direcciones mientras escribes la calle usando CartoCiudad (API oficial española)
  useEffect(() => {
    const searchQuery = value.calle?.trim()
    
    if (!searchQuery || searchQuery.length < GEOCODING_CONFIG.MIN_SEARCH_LENGTH) {
      setSearchResults([])
      return
    }

    const buscarDirecciones = async () => {
      setLoading(true)
      try {
        // Primero intenta con CartoCiudad (más preciso para España)
        const cartoCiudadUrl = buildCartoCiudadSearchUrl(searchQuery)
        const response = await fetch(cartoCiudadUrl)
        
        if (response.ok) {
          const data = await response.json()
          console.log("[Direccion] CartoCiudad respuesta:", data)
          
          if (data && Array.isArray(data)) {
            const parsed = data.map(parseCartoCiudadResult)
            setSearchResults(parsed)
            setShowSuggestions(parsed.length > 0)
            setLoading(false)
            return
          }
        }
        
        // Fallback a Nominatim si CartoCiudad falla
        console.log("[Direccion] Fallback a Nominatim")
        const nominatimUrl = buildNominatimSearchUrl(searchQuery)
        const nominatimResponse = await fetch(nominatimUrl, {
          headers: getNominatimHeaders()
        })
        
        if (nominatimResponse.ok) {
          const nominatimData: NominatimResult[] = await nominatimResponse.json()
          const parsed: ParsedAddress[] = nominatimData.map(r => ({
            display_name: r.display_name,
            road: r.address.road,
            house_number: r.address.house_number,
            postcode: r.address.postcode,
            city: r.address.city || r.address.town || r.address.village,
            province: r.address.state || r.address.province
          }))
          setSearchResults(parsed)
          setShowSuggestions(parsed.length > 0)
        }
      } catch (error) {
        console.error("Error buscando direcciones:", error)
      } finally {
        setLoading(false)
      }
    }

    // Debounce
    const timeoutId = setTimeout(buscarDirecciones, GEOCODING_CONFIG.DEBOUNCE_SEARCH)
    
    return () => clearTimeout(timeoutId)
  }, [value.calle])

  // Buscar por código postal (solo España)
  useEffect(() => {
    const cp = value.codigoPostal?.trim()
    
    if (!cp || !isValidSpanishPostalCode(cp)) {
      return
    }

    const buscarPorCP = async () => {
      setCpLoading(true)
      try {
        // Búsqueda centralizada de códigos postales españoles
        const url = buildPostalCodeUrl(cp)
        const response = await fetch(url)
        
        if (response.ok) {
          const data = await response.json()
          
          if (data.places && data.places.length > 0) {
            const place = data.places[0]
            onChange({
              ...value,
              municipio: place["place name"] || value.municipio,
              provincia: place.state || value.provincia,
            })
          }
        }
      } catch (error) {
        console.error("Error buscando CP:", error)
      } finally {
        setCpLoading(false)
      }
    }

    // Debounce
    const timeoutId = setTimeout(buscarPorCP, GEOCODING_CONFIG.DEBOUNCE_CP)
    
    return () => clearTimeout(timeoutId)
  }, [value.codigoPostal])

  const seleccionarDireccion = (result: ParsedAddress) => {
    onChange({
      calle: [result.road, result.house_number].filter(Boolean).join(" ") || result.full_address?.split(",")[0] || result.display_name.split(",")[0],
      codigoPostal: result.postcode || value.codigoPostal,
      municipio: result.city || value.municipio,
      provincia: result.province || value.provincia,
    })
    
    setShowSuggestions(false)
    setSearchResults([])
  }

  return (
    <div className="space-y-4" ref={wrapperRef}>
      <div className="grid grid-cols-1 gap-4">
        <div>
          <Label htmlFor="calle">Dirección</Label>
          <div className="relative">
            <Input
              id="calle"
              value={value.calle}
              onChange={(e) => {
                onChange({ ...value, calle: e.target.value })
                setShowSuggestions(true)
              }}
              placeholder="Escribe una dirección..."
              disabled={disabled}
              autoComplete="off"
            />
            {loading && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          
          {/* Sugerencias de direcciones */}
          {showSuggestions && searchResults.length > 0 && (
            <div className="relative">
              <Command className="absolute top-1 left-0 right-0 z-[99999] border rounded-md shadow-lg bg-white dark:bg-gray-950">
                <CommandList>
                  <CommandEmpty>No se encontraron resultados</CommandEmpty>
                  <CommandGroup>
                    {searchResults.map((result, idx) => (
                      <CommandItem
                        key={idx}
                        onSelect={() => seleccionarDireccion(result)}
                        className="cursor-pointer"
                      >
                        <MapPin className="mr-2 h-4 w-4" />
                        <span className="text-sm">{result.display_name}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <Label htmlFor="codigoPostal">Código Postal</Label>
            <div className="relative">
              <Input
                id="codigoPostal"
                value={value.codigoPostal}
                onChange={(e) => {
                  const cp = e.target.value.replace(/\D/g, "").slice(0, 5)
                  onChange({ ...value, codigoPostal: cp })
                }}
                placeholder="28001"
                maxLength={5}
                disabled={disabled}
              />
              {cpLoading && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="municipio">Municipio</Label>
            <Input
              id="municipio"
              value={value.municipio}
              onChange={(e) => onChange({ ...value, municipio: e.target.value })}
              placeholder="Madrid"
              disabled={disabled}
            />
          </div>

          <div>
            <Label htmlFor="provincia">Provincia</Label>
            <Input
              id="provincia"
              value={value.provincia}
              onChange={(e) => onChange({ ...value, provincia: e.target.value })}
              placeholder="Madrid"
              disabled={disabled}
            />
          </div>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        💡 Escribe la dirección para ver sugerencias, o introduce el CP para autocompletar municipio/provincia
      </p>
    </div>
  )
}

"use client"

import { useState, useEffect, useRef } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, MapPin } from "lucide-react"
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { GEOCODING_CONFIG, isValidSpanishPostalCode } from "@/lib/geocoding-config"
import { buscarDireccionesApi, completarDireccionApi, municipioPorCPApi, type DireccionSugerida } from "@/lib/geocoding-client"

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

export function DireccionAutocomplete({ value, onChange, disabled }: DireccionAutocompleteProps) {
  const [loading, setLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<DireccionSugerida[]>([])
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

  // Buscar direcciones mientras escribes la calle (vía /api/geocode: CartoCiudad -> Photon)
  const saltarBusqueda = useRef(false)
  useEffect(() => {
    if (saltarBusqueda.current) {
      saltarBusqueda.current = false
      return
    }
    const searchQuery = value.calle?.trim()

    if (!searchQuery || searchQuery.length < GEOCODING_CONFIG.MIN_SEARCH_LENGTH) {
      setSearchResults([])
      return
    }

    const ctrl = new AbortController()
    const timeoutId = setTimeout(async () => {
      setLoading(true)
      const res = await buscarDireccionesApi(searchQuery, ctrl.signal)
      if (ctrl.signal.aborted) return
      setSearchResults(res)
      setShowSuggestions(res.length > 0)
      setLoading(false)
    }, GEOCODING_CONFIG.DEBOUNCE_SEARCH)

    return () => {
      clearTimeout(timeoutId)
      ctrl.abort()
      setLoading(false)
    }
  }, [value.calle])

  // Buscar municipio y provincia por código postal (solo España)
  useEffect(() => {
    const cp = value.codigoPostal?.trim()
    if (!cp || !isValidSpanishPostalCode(cp)) return
    let vivo = true
    const timeoutId = setTimeout(async () => {
      setCpLoading(true)
      const r = await municipioPorCPApi(cp)
      if (vivo && r) {
        onChange({ ...value, municipio: r.municipio || value.municipio, provincia: r.provincia || value.provincia })
      }
      if (vivo) setCpLoading(false)
    }, GEOCODING_CONFIG.DEBOUNCE_CP)
    return () => {
      vivo = false
      clearTimeout(timeoutId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.codigoPostal])

  const seleccionarDireccion = async (sugerida: DireccionSugerida) => {
    const result = await completarDireccionApi(sugerida)
    saltarBusqueda.current = true
    onChange({
      calle: [result.road, result.house_number].filter(Boolean).join(" ") || result.display_name.split(",")[0],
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

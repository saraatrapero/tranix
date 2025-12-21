"use client"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { 
  GEOCODING_CONFIG, 
  buildCartoCiudadSearchUrl,
  buildNominatimSearchUrl, 
  getNominatimHeaders,
  parseCartoCiudadResult,
  type ParsedAddress
} from "@/lib/geocoding-config"

export function DireccionAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder = "Buscar dirección en España...",
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  onSelect: (data: {
    calle: string
    ciudad: string
    codigo_postal: string
    pais: string
    display_name: string
  }) => void
  placeholder?: string
  disabled?: boolean
}) {
  const [results, setResults] = useState<ParsedAddress[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  const handleSearch = async (query: string) => {
    setLoading(true)
    setError(undefined)
    setResults([])
    try {
      // Primero intenta con CartoCiudad (API oficial española - más precisa)
      const cartoCiudadUrl = buildCartoCiudadSearchUrl(query)
      const response = await fetch(cartoCiudadUrl)
      
      if (response.ok) {
        const data = await response.json()
        console.log("[DireccionUI] CartoCiudad respuesta:", data)
        
        if (data && Array.isArray(data)) {
          const parsed = data.map(parseCartoCiudadResult)
          setResults(parsed)
          setLoading(false)
          return
        }
      }
      
      // Fallback a Nominatim
      console.log("[DireccionUI] Fallback a Nominatim")
      const nominatimUrl = buildNominatimSearchUrl(query)
      const nominatimResponse = await fetch(nominatimUrl, {
        headers: getNominatimHeaders()
      })
      
      if (nominatimResponse.ok) {
        const nominatimData = await nominatimResponse.json()
        const parsed: ParsedAddress[] = nominatimData.map((r: any) => ({
          display_name: r.display_name,
          road: r.address?.road,
          house_number: r.address?.house_number,
          postcode: r.address?.postcode,
          city: r.address?.city || r.address?.town || r.address?.village,
          province: r.address?.state || r.address?.province
        }))
        setResults(parsed)
      }
    } catch (e) {
      setError("Error buscando dirección")
      console.error("Error en búsqueda de dirección:", e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-2">
      <Input
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          if (e.target.value.length > GEOCODING_CONFIG.MIN_SEARCH_LENGTH) {
            handleSearch(e.target.value)
          }
        }}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
      />
      {loading && <div className="text-xs text-muted-foreground">Buscando...</div>}
      {error && <div className="text-xs text-red-600">{error}</div>}
      {results.length > 0 && (
        <div className="border rounded bg-white shadow p-2 max-h-56 overflow-auto z-[99999]">
          {results.map((r, idx) => (
            <button
              key={idx}
              type="button"
              className="block w-full text-left px-2 py-1 hover:bg-muted rounded"
              onClick={() => {
                onSelect({
                  calle: r.road || r.full_address?.split(",")[0] || r.display_name.split(",")[0] || "",
                  ciudad: r.city || "",
                  codigo_postal: r.postcode || "",
                  pais: "España",
                  display_name: r.display_name,
                })
                setResults([])
              }}
            >
              <div className="font-medium text-sm">{r.display_name}</div>
              <div className="text-xs text-muted-foreground">
                {[r.road, r.postcode, r.city].filter(Boolean).join(" • ")}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

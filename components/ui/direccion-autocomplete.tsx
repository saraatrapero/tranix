"use client"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { 
  GEOCODING_CONFIG, 
  buildNominatimSearchUrl, 
  getNominatimHeaders 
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
  const [results, setResults] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  const handleSearch = async (query: string) => {
    setLoading(true)
    setError(undefined)
    setResults([])
    try {
      // Búsqueda centralizada en España usando módulo de configuración
      const url = buildNominatimSearchUrl(query)
      const res = await fetch(url, {
        headers: getNominatimHeaders()
      })
      const data = await res.json()
      setResults(data)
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
        <div className="border rounded bg-white shadow p-2 max-h-56 overflow-auto z-10">
          {results.map((r: any) => (
            <button
              key={r.place_id}
              type="button"
              className="block w-full text-left px-2 py-1 hover:bg-muted"
              onClick={() => {
                onSelect({
                  calle: r.address.road || "",
                  ciudad: r.address.city || r.address.town || r.address.village || "",
                  codigo_postal: r.address.postcode || "",
                  pais: r.address.country || "",
                  display_name: r.display_name,
                })
                setResults([])
              }}
            >
              <div className="font-medium">{r.display_name}</div>
              <div className="text-xs text-muted-foreground">
                {r.address.road || ""} {r.address.postcode || ""} {r.address.city || r.address.town || r.address.village || ""}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

"use client"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export function DireccionAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder = "Buscar dirección...",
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
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(query)}`
      )
      const data = await res.json()
      setResults(data)
    } catch (e) {
      setError("Error buscando dirección")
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
          if (e.target.value.length > 4) handleSearch(e.target.value)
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

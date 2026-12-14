"use client"
import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { GEOCODING_CONFIG } from "@/lib/geocoding-config"
import { buscarDireccionesApi, completarDireccionApi, type DireccionSugerida } from "@/lib/geocoding-client"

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
  const [results, setResults] = useState<DireccionSugerida[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  const saltar = useRef(false)

  // Búsqueda con espera (debounce) a través de /api/geocode: CartoCiudad -> Photon
  useEffect(() => {
    if (saltar.current) {
      saltar.current = false
      return
    }
    const q = value.trim()
    if (q.length <= GEOCODING_CONFIG.MIN_SEARCH_LENGTH) {
      setResults([])
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setLoading(true)
      setError(undefined)
      const res = await buscarDireccionesApi(q, ctrl.signal)
      if (ctrl.signal.aborted) return
      setResults(res)
      setLoading(false)
    }, GEOCODING_CONFIG.DEBOUNCE_SEARCH)
    return () => {
      clearTimeout(t)
      ctrl.abort()
      setLoading(false)
    }
  }, [value])

  return (
    <div className="space-y-2">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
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
              onClick={async () => {
                const d = await completarDireccionApi(r)
                saltar.current = true
                onSelect({
                  calle: [d.road, d.house_number].filter(Boolean).join(" ") || d.display_name.split(",")[0] || "",
                  ciudad: d.city || "",
                  codigo_postal: d.postcode || "",
                  pais: "España",
                  display_name: d.display_name,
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

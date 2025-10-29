"use client"

import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"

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
  const [cpError, setCpError] = useState<string | null>(null)

  // Cuando cambia el código postal, buscar municipio y provincia
  useEffect(() => {
    const cp = value.codigoPostal?.trim()
    
    if (!cp || cp.length !== 5) {
      setCpError(null)
      return
    }

    const buscarDireccion = async () => {
      setLoading(true)
      setCpError(null)

      try {
        // API de códigos postales de España (gratuita)
        const response = await fetch(`https://api.zippopotam.us/es/${cp}`)
        
        if (!response.ok) {
          throw new Error("Código postal no encontrado")
        }

        const data = await response.json()
        
        if (data.places && data.places.length > 0) {
          const place = data.places[0]
          
          onChange({
            ...value,
            municipio: place["place name"] || "",
            provincia: place.state || "",
          })
        } else {
          setCpError("No se encontró información para este CP")
        }
      } catch (error) {
        console.error("Error buscando CP:", error)
        setCpError("Error al buscar código postal")
      } finally {
        setLoading(false)
      }
    }

    // Debounce de 500ms
    const timeoutId = setTimeout(buscarDireccion, 500)
    
    return () => clearTimeout(timeoutId)
  }, [value.codigoPostal])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <Label htmlFor="calle">Calle / Dirección</Label>
          <Input
            id="calle"
            value={value.calle}
            onChange={(e) => onChange({ ...value, calle: e.target.value })}
            placeholder="Calle Principal, 123"
            disabled={disabled}
          />
        </div>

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
            {loading && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          {cpError && (
            <p className="text-xs text-destructive mt-1">{cpError}</p>
          )}
        </div>

        <div>
          <Label htmlFor="municipio">Municipio</Label>
          <Input
            id="municipio"
            value={value.municipio}
            onChange={(e) => onChange({ ...value, municipio: e.target.value })}
            placeholder="Madrid"
            disabled={disabled}
            className="bg-muted/50"
          />
        </div>

        <div className="col-span-2">
          <Label htmlFor="provincia">Provincia</Label>
          <Input
            id="provincia"
            value={value.provincia}
            onChange={(e) => onChange({ ...value, provincia: e.target.value })}
            placeholder="Madrid"
            disabled={disabled}
            className="bg-muted/50"
          />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        💡 Introduce el código postal y se autocompletarán el municipio y provincia
      </p>
    </div>
  )
}

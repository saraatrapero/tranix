"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"

interface DireccionData {
  calle: string
  numero: string
  codigoPostal: string
  ciudad: string
  provincia: string
}

interface DireccionFormProps {
  value: DireccionData
  onChange: (data: DireccionData) => void
  disabled?: boolean
  required?: boolean
}

export function DireccionForm({ value, onChange, disabled, required = false }: DireccionFormProps) {
  const [loading, setLoading] = useState(false)

  const handleChange = (field: keyof DireccionData, val: string) => {
    onChange({ ...value, [field]: val })
  }

  // Buscar ciudad y provincia por código postal
  const handleCodigoPostalChange = async (cp: string) => {
    handleChange("codigoPostal", cp)

    // Solo buscar si es un CP español válido (5 dígitos)
    if (!/^\d{5}$/.test(cp)) {
      return
    }

    setLoading(true)
    try {
      // API gratuita de códigos postales españoles
      const response = await fetch(`https://api.zippopotam.us/es/${cp}`)
      
      if (response.ok) {
        const data = await response.json()
        
        if (data.places && data.places.length > 0) {
          const place = data.places[0]
          onChange({
            ...value,
            codigoPostal: cp,
            ciudad: place["place name"] || value.ciudad,
            provincia: place.state || value.provincia,
          })
        }
      }
    } catch (error) {
      console.error("Error buscando código postal:", error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Calle y número en la misma fila */}
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-2">
          <Label htmlFor="calle">
            Calle {required && <span className="text-destructive">*</span>}
          </Label>
          <Input
            id="calle"
            placeholder="Calle Principal"
            value={value.calle}
            onChange={(e) => handleChange("calle", e.target.value)}
            disabled={disabled}
            required={required}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="numero">
            Número {required && <span className="text-destructive">*</span>}
          </Label>
          <Input
            id="numero"
            placeholder="123"
            value={value.numero}
            onChange={(e) => handleChange("numero", e.target.value)}
            disabled={disabled}
            required={required}
          />
        </div>
      </div>

      {/* Código postal con autocompletado */}
      <div className="space-y-2">
        <Label htmlFor="codigoPostal">
          Código Postal {required && <span className="text-destructive">*</span>}
        </Label>
        <div className="relative">
          <Input
            id="codigoPostal"
            placeholder="28001"
            value={value.codigoPostal}
            onChange={(e) => handleCodigoPostalChange(e.target.value)}
            disabled={disabled}
            maxLength={5}
            required={required}
          />
          {loading && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Introduce el código postal y autocompletaremos la ciudad y provincia
        </p>
      </div>

      {/* Ciudad y provincia */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="ciudad">
            Ciudad {required && <span className="text-destructive">*</span>}
          </Label>
          <Input
            id="ciudad"
            placeholder="Madrid"
            value={value.ciudad}
            onChange={(e) => handleChange("ciudad", e.target.value)}
            disabled={disabled}
            required={required}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="provincia">
            Provincia {required && <span className="text-destructive">*</span>}
          </Label>
          <Input
            id="provincia"
            placeholder="Madrid"
            value={value.provincia}
            onChange={(e) => handleChange("provincia", e.target.value)}
            disabled={disabled}
            required={required}
          />
        </div>
      </div>
    </div>
  )
}

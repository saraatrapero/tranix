/** Cliente de direcciones para componentes del navegador: solo habla con /api/geocode (mismo origen). */
export interface DireccionSugerida {
  display_name: string
  road?: string
  house_number?: string
  postcode?: string
  city?: string
  province?: string
  lat?: number
  lon?: number
  id?: string
  type?: string
}

export async function buscarDireccionesApi(q: string, signal?: AbortSignal): Promise<DireccionSugerida[]> {
  try {
    const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, { signal })
    if (!r.ok) return []
    const j = await r.json()
    return Array.isArray(j?.results) ? j.results : []
  } catch {
    return []
  }
}

/** Completa código postal y coordenadas de un candidato de CartoCiudad al seleccionarlo. */
export async function completarDireccionApi(d: DireccionSugerida): Promise<DireccionSugerida> {
  if (d.postcode || !d.id || !d.type) return d
  try {
    const r = await fetch(`/api/geocode?id=${encodeURIComponent(d.id)}&type=${encodeURIComponent(d.type)}`)
    if (!r.ok) return d
    const j = await r.json()
    const x = j?.result
    return x ? { ...d, ...Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== "")) } : d
  } catch {
    return d
  }
}

export async function municipioPorCPApi(cp: string): Promise<{ municipio: string; provincia: string } | null> {
  try {
    const r = await fetch(`/api/geocode?cp=${encodeURIComponent(cp)}`)
    if (!r.ok) return null
    return (await r.json())?.result ?? null
  } catch {
    return null
  }
}

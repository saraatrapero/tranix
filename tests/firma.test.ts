import { describe, expect, it, vi } from "vitest"

// Módulos de servidor que no hacen falta para la lógica pura
vi.mock("next/headers", () => ({ headers: async () => new Map(), cookies: async () => ({ get: () => undefined }) }))
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => null }))

process.env.SESSION_SECRET = "secreto-de-pruebas-0123456789"

import { canonico, hashEvento, verificarCadena, dispositivoDe } from "@/lib/firma-evidencias"
import { signSession, verifySession, tokenFirmaAlbaran, estadoTokenFirma } from "@/lib/session"

describe("sesión firmada", () => {
  it("verifica una sesión válida y rechaza una manipulada", async () => {
    const t = await signSession({ userId: "u1", roles: ["admin"] })
    expect(await verifySession(t)).toMatchObject({ userId: "u1", roles: ["admin"] })
    const [payload, firma] = t.split(".")
    const falsa = Buffer.from(JSON.stringify({ userId: "u1", roles: ["admin", "x"] })).toString("base64url")
    expect(await verifySession(`${falsa}.${firma}`)).toBeNull()
    expect(await verifySession(`${payload}.`)).toBeNull()
    expect(await verifySession(undefined)).toBeNull()
  })

  it("token de firma de albarán: válido, caducado e inválido", async () => {
    const id = "11111111-2222-3333-4444-555555555555"
    const t = await tokenFirmaAlbaran(id, 60_000)
    expect(await estadoTokenFirma(id, t)).toBe("valido")
    expect(await estadoTokenFirma("99999999-2222-3333-4444-555555555555", t)).toBe("invalido")
    const viejo = await tokenFirmaAlbaran(id, -1000)
    expect(await estadoTokenFirma(id, viejo)).toBe("caducado")
    expect(await estadoTokenFirma(id, viejo, 60_000)).toBe("valido")
    expect(await estadoTokenFirma(id, null)).toBe("invalido")
  })
})

describe("evidencias de firma", () => {
  const cadena = () => {
    let prev: string | null = null
    return ["enlace_abierto", "consentimiento_aceptado", "firma_registrada"].map((tipo, i) => {
      const e: any = { albaran_id: "a1", seq: i + 1, creado_en: `2026-12-25T10:0${i}:00Z`, tipo, actor: "Ana", ip: "1.2.3.4", user_agent: "x", datos: { i }, hash_prev: prev }
      e.hash = hashEvento(e)
      prev = e.hash
      return e
    })
  }

  it("JSON canónico independiente del orden de claves", () => {
    expect(canonico({ b: 1, a: { d: 2, c: 3 } })).toBe(canonico({ a: { c: 3, d: 2 }, b: 1 }))
  })

  it("la cadena es válida y detecta cualquier cambio", () => {
    const ev = cadena()
    expect(verificarCadena(ev)).toEqual({ valida: true })
    const tocada = cadena()
    tocada[1].ip = "9.9.9.9"
    expect(verificarCadena(tocada)).toEqual({ valida: false, fallaEn: 2 })
    const sinUno = cadena()
    sinUno.splice(1, 1)
    expect(verificarCadena(sinUno).valida).toBe(false)
  })

  it("describe el dispositivo", () => {
    expect(dispositivoDe("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Mobile Safari/604.1")).toBe("iPhone · Safari 18")
    expect(dispositivoDe(null)).toBe("—")
  })
})

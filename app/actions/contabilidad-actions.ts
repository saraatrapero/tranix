"use server"
import { registrarErrorServidor } from "@/lib/errores-servidor"

import { exigirModulo } from "@/lib/auth-helpers"
import { createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

// Función auxiliar para generar SHA-256 compatible con Edge/Vercel
async function sha256(message: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(message)
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

// ============================================
// TIPOS
// ============================================

export interface ConfiguracionFiscal {
  id: string
  nif_empresa: string
  razon_social: string
  nombre_comercial?: string
  direccion_fiscal: string
  codigo_postal: string
  ciudad: string
  provincia: string
  pais: string
  email_fiscal?: string
  telefono?: string
  verifactu_activo: boolean
  verifactu_modo: 'test' | 'produccion'
  serie_facturas_defecto: string
  tipo_iva_general: number
  tipo_iva_reducido: number
  tipo_iva_superreducido: number
  retencion_irpf_defecto: number
}

export interface RegistroVerifactu {
  id: string
  factura_id: string
  id_registro: string
  nif_emisor: string
  numero_factura: string
  serie_factura: string
  fecha_expedicion: string
  tipo_factura: string
  base_imponible: number
  cuota_iva: number
  tipo_iva: number
  total_factura: number
  hash_factura: string
  hash_anterior?: string
  codigo_qr: string
  estado_envio: 'pendiente' | 'enviado' | 'aceptado' | 'rechazado' | 'error'
  fecha_envio?: string
  csv_aeat?: string
}

export interface LibroIVAEmitida {
  id: string
  factura_id: string
  ejercicio: number
  periodo: string
  fecha_expedicion: string
  numero_factura: string
  nif_destinatario?: string
  nombre_destinatario?: string
  base_imponible_21: number
  cuota_iva_21: number
  base_imponible_10: number
  cuota_iva_10: number
  base_imponible_4: number
  cuota_iva_4: number
  total_base: number
  total_cuota: number
  total_factura: number
}

export interface LibroIVARecibida {
  id: string
  ejercicio: number
  periodo: string
  fecha_expedicion: string
  fecha_recepcion: string
  numero_factura: string
  nif_proveedor: string
  nombre_proveedor: string
  base_imponible: number
  tipo_iva: number
  cuota_iva_soportado: number
  cuota_deducible: number
  total_factura: number
  documento_url?: string
}

export interface AsientoContable {
  id: string
  numero_asiento: number
  fecha: string
  ejercicio: number
  periodo: string
  concepto: string
  tipo_documento?: string
  documento_id?: string
  total_debe: number
  total_haber: number
  estado: 'borrador' | 'validado' | 'contabilizado'
  lineas?: LineaAsiento[]
}

export interface LineaAsiento {
  id: string
  asiento_id: string
  cuenta_id: string
  codigo_cuenta: string
  debe: number
  haber: number
  concepto?: string
  tercero_nombre?: string
}

export interface CuentaContable {
  id: string
  codigo: string
  nombre: string
  tipo: string
  naturaleza: string
  nivel: number
  activa: boolean
}

export interface ResumenIVA {
  ejercicio: number
  periodo: string
  iva_repercutido: number
  iva_soportado: number
  resultado: number
  num_facturas_emitidas: number
  num_facturas_recibidas: number
}

// ============================================
// CONFIGURACIÓN FISCAL
// ============================================

export async function getConfiguracionFiscal() {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Primero obtener datos de configuracion_empresa como base
    const { data: configEmpresa } = await supabase
      .from("configuracion_empresa")
      .select("*")
      .limit(1)
      .maybeSingle()

    // Intentar obtener configuracion_fiscal
    let { data, error } = await supabase
      .from("configuracion_fiscal")
      .select("*")
      .limit(1)
      .maybeSingle()

    // Si hay error (tabla no existe) o no hay datos, crear config desde empresa
    if (error || !data) {
      if (configEmpresa) {
        // Construir objeto de configuración fiscal desde empresa
        const configDesdeEmpresa: ConfiguracionFiscal = {
          id: "temp-" + Date.now(),
          nif_empresa: configEmpresa.nif || "",
          razon_social: configEmpresa.nombre_empresa || "",
          direccion_fiscal: configEmpresa.direccion || "",
          codigo_postal: "00000",
          ciudad: "Sin especificar",
          provincia: "Sin especificar",
          pais: "ES",
          email_fiscal: configEmpresa.email || "",
          telefono: configEmpresa.telefono || "",
          verifactu_activo: false,
          verifactu_modo: "test",
          serie_facturas_defecto: "F",
          tipo_iva_general: 21,
          tipo_iva_reducido: 10,
          tipo_iva_superreducido: 4,
          retencion_irpf_defecto: 15
        }

        // Intentar crear en la tabla si existe
        if (!error || error.code === 'PGRST116') { // PGRST116 = no rows returned
          const { data: created, error: createError } = await supabase
            .from("configuracion_fiscal")
            .insert([{
              nif_empresa: configDesdeEmpresa.nif_empresa,
              razon_social: configDesdeEmpresa.razon_social,
              direccion_fiscal: configDesdeEmpresa.direccion_fiscal,
              codigo_postal: configDesdeEmpresa.codigo_postal,
              ciudad: configDesdeEmpresa.ciudad,
              provincia: configDesdeEmpresa.provincia,
              pais: configDesdeEmpresa.pais,
              email_fiscal: configDesdeEmpresa.email_fiscal,
              telefono: configDesdeEmpresa.telefono,
              verifactu_activo: configDesdeEmpresa.verifactu_activo,
              verifactu_modo: configDesdeEmpresa.verifactu_modo,
              serie_facturas_defecto: configDesdeEmpresa.serie_facturas_defecto,
              tipo_iva_general: configDesdeEmpresa.tipo_iva_general,
              tipo_iva_reducido: configDesdeEmpresa.tipo_iva_reducido,
              tipo_iva_superreducido: configDesdeEmpresa.tipo_iva_superreducido,
              retencion_irpf_defecto: configDesdeEmpresa.retencion_irpf_defecto
            }])
            .select()
            .single()

          if (!createError && created) {
            return { success: true, data: created }
          }
        }

        // Si no se pudo crear, devolver el objeto construido
        return { success: true, data: configDesdeEmpresa }
      }

      return { success: false, error: "No hay configuración de empresa" }
    }

    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error obteniendo configuración fiscal:", error)
    return { success: false, error: error.message }
  }
}

export async function guardarConfiguracionFiscal(config: Partial<ConfiguracionFiscal>) {
  const __auth = await exigirModulo("contabilidad", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Verificar si ya existe configuración
    const { data: existing } = await supabase
      .from("configuracion_fiscal")
      .select("id")
      .limit(1)
      .single()

    let result
    if (existing) {
      // Actualizar
      result = await supabase
        .from("configuracion_fiscal")
        .update({ ...config, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .select()
        .single()
    } else {
      // Crear
      result = await supabase
        .from("configuracion_fiscal")
        .insert([config])
        .select()
        .single()
    }

    if (result.error) throw result.error

    revalidatePath("/contabilidad")
    return { success: true, data: result.data }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error guardando configuración fiscal:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// VERIFACTU - GENERACIÓN DE HASH Y QR
// ============================================

export async function generarHashFactura(
  nifEmisor: string,
  numeroFactura: string,
  fechaExpedicion: string,
  total: number,
  hashAnterior?: string
): Promise<string> {
  // Construir cadena según especificación Verifactu
  const cadena = `${nifEmisor}|${numeroFactura}|${fechaExpedicion}|${total.toFixed(2)}|${hashAnterior || 'INICIO'}`
  
  // Generar SHA-256 usando Web Crypto API (compatible con Edge/Vercel)
  return sha256(cadena)
}

export async function generarCodigoQRVerifactu(
  nifEmisor: string,
  numeroFactura: string,
  fecha: string,
  total: number,
  hash: string
): Promise<string> {
  // URL de verificación de la AEAT (formato oficial)
  const baseUrl = 'https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR'
  const params = new URLSearchParams({
    nif: nifEmisor,
    numserie: numeroFactura,
    fecha: fecha,
    importe: total.toFixed(2),
    huella: hash.substring(0, 8)
  })
  
  return `${baseUrl}?${params.toString()}`
}

// ============================================
// REGISTRO VERIFACTU
// ============================================

export async function registrarFacturaVerifactu(facturaId: string) {
  const __auth = await exigirModulo("contabilidad", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Primero intentar obtener configuración fiscal
    let { data: config } = await supabase
      .from("configuracion_fiscal")
      .select("*")
      .limit(1)
      .maybeSingle()

    // Si no hay configuración fiscal, intentar crearla desde configuracion_empresa
    if (!config) {
      const { data: configEmpresa } = await supabase
        .from("configuracion_empresa")
        .select("*")
        .limit(1)
        .maybeSingle()

      if (configEmpresa && configEmpresa.nif) {
        // Extraer código postal, ciudad y provincia de la dirección si es posible
        const direccion = configEmpresa.direccion || ""
        
        // Crear configuración fiscal automáticamente con todos los campos requeridos
        const { data: nuevaConfig, error: createError } = await supabase
          .from("configuracion_fiscal")
          .insert([{
            nif_empresa: configEmpresa.nif,
            razon_social: configEmpresa.nombre_empresa,
            direccion_fiscal: direccion,
            codigo_postal: "00000", // Valor por defecto - el usuario debe actualizarlo
            ciudad: "Sin especificar",
            provincia: "Sin especificar",
            pais: "ES",
            email_fiscal: configEmpresa.email || "",
            telefono: configEmpresa.telefono || "",
            verifactu_activo: false,
            verifactu_modo: "test",
            serie_facturas_defecto: "F",
            tipo_iva_general: 21,
            tipo_iva_reducido: 10,
            tipo_iva_superreducido: 4,
            retencion_irpf_defecto: 15
          }])
          .select()
          .single()

        if (createError) {
          registrarErrorServidor("[Verifactu] Error creando config fiscal:", createError)
          // Si no se puede insertar pero tenemos datos de empresa, usar config temporal
          config = {
            id: "temp",
            nif_empresa: configEmpresa.nif,
            razon_social: configEmpresa.nombre_empresa,
            direccion_fiscal: configEmpresa.direccion || "",
            codigo_postal: "00000",
            ciudad: "Sin especificar",
            provincia: "Sin especificar",
            pais: "ES",
            email_fiscal: configEmpresa.email || "",
            telefono: configEmpresa.telefono || "",
            verifactu_activo: false,
            verifactu_modo: "test",
            serie_facturas_defecto: "F",
            tipo_iva_general: 21,
            tipo_iva_reducido: 10,
            tipo_iva_superreducido: 4,
            retencion_irpf_defecto: 15
          }
        } else if (nuevaConfig) {
          config = nuevaConfig
        }
      }

      // Si aún no hay config, dar instrucciones claras
      if (!config) {
        return { 
          success: false, 
          error: "Configure primero los datos de la empresa en Configuración → Empresa (NIF obligatorio)" 
        }
      }
    }

    // Obtener datos de la factura
    const { data: factura, error: facturaError } = await supabase
      .from("facturas")
      .select(`
        *,
        cliente:clientes (
          id, nombre, apellidos, empresa, nif, email
        )
      `)
      .eq("id", facturaId)
      .single()

    if (facturaError) throw facturaError

    // Obtener último hash para encadenamiento
    const { data: ultimoRegistro } = await supabase
      .from("registro_verifactu")
      .select("hash_factura")
      .eq("nif_emisor", config.nif_empresa)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()

    const hashAnterior = ultimoRegistro?.hash_factura || null

    // Calcular base imponible e IVA
    const baseImponible = factura.subtotal || 0
    const cuotaIva = factura.iva || 0
    const tipoIva = baseImponible > 0 ? Math.round((cuotaIva / baseImponible) * 100) : config.tipo_iva_general
    const totalFactura = factura.total || 0

    // Generar hash (await porque es async)
    const fechaExpedicion = factura.fecha_emision
    const hash = await generarHashFactura(
      config.nif_empresa,
      factura.numero_factura,
      fechaExpedicion,
      totalFactura,
      hashAnterior
    )

    // Generar código QR (await porque es async)
    const codigoQR = await generarCodigoQRVerifactu(
      config.nif_empresa,
      factura.numero_factura,
      fechaExpedicion,
      totalFactura,
      hash
    )

    // Datos del destinatario
    const nombreDestinatario = factura.cliente?.empresa || 
      `${factura.cliente?.nombre || ''} ${factura.cliente?.apellidos || ''}`.trim()

    // Crear registro Verifactu
    const idRegistro = `VF-${config.nif_empresa}-${factura.numero_factura}-${Date.now()}`
    
    const huella = JSON.stringify({
      nif_emisor: config.nif_empresa,
      numero: factura.numero_factura,
      fecha: fechaExpedicion,
      total: totalFactura,
      hash_anterior: hashAnterior
    })

    const { data: registro, error: registroError } = await supabase
      .from("registro_verifactu")
      .insert([{
        factura_id: facturaId,
        id_registro: idRegistro,
        nif_emisor: config.nif_empresa,
        numero_factura: factura.numero_factura,
        serie_factura: config.serie_facturas_defecto,
        fecha_expedicion: fechaExpedicion,
        tipo_factura: 'F1',
        descripcion_operacion: 'Prestación de servicios',
        nif_destinatario: factura.cliente?.nif,
        nombre_destinatario: nombreDestinatario,
        base_imponible: baseImponible,
        cuota_iva: cuotaIva,
        tipo_iva: tipoIva,
        total_factura: totalFactura,
        hash_factura: hash,
        hash_anterior: hashAnterior,
        huella_completa: huella,
        codigo_qr: codigoQR,
        qr_generado_at: new Date().toISOString(),
        estado_envio: 'pendiente'
      }])
      .select()
      .single()

    if (registroError) throw registroError

    // Registrar en libro de IVA emitidas
    const ejercicio = new Date(fechaExpedicion).getFullYear()
    const mes = new Date(fechaExpedicion).getMonth() + 1
    const periodo = mes.toString().padStart(2, '0')

    await supabase.from("libro_iva_emitidas").insert([{
      factura_id: facturaId,
      registro_verifactu_id: registro.id,
      ejercicio,
      periodo,
      fecha_expedicion: fechaExpedicion,
      numero_factura: factura.numero_factura,
      serie: config.serie_facturas_defecto,
      nif_destinatario: factura.cliente?.nif,
      nombre_destinatario: nombreDestinatario,
      base_imponible_21: tipoIva >= 20 ? baseImponible : 0,
      cuota_iva_21: tipoIva >= 20 ? cuotaIva : 0,
      base_imponible_10: tipoIva >= 9 && tipoIva < 20 ? baseImponible : 0,
      cuota_iva_10: tipoIva >= 9 && tipoIva < 20 ? cuotaIva : 0,
      base_imponible_4: tipoIva < 9 && tipoIva > 0 ? baseImponible : 0,
      cuota_iva_4: tipoIva < 9 && tipoIva > 0 ? cuotaIva : 0,
      total_base: baseImponible,
      total_cuota: cuotaIva,
      total_factura: totalFactura
    }])

    revalidatePath("/contabilidad")
    revalidatePath("/facturacion")

    return { 
      success: true, 
      data: registro,
      message: "Factura registrada en Verifactu correctamente"
    }
  } catch (error: any) {
    registrarErrorServidor("[Verifactu] Error registrando factura:", error)
    return { success: false, error: error.message }
  }
}

// Obtener detalles completos de un registro Verifactu con la factura y sus líneas
export async function getDetalleRegistroVerifactu(registroId: string) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener el registro con la factura relacionada
    const { data: registro, error: regError } = await supabase
      .from("registro_verifactu")
      .select("*")
      .eq("id", registroId)
      .single()

    if (regError) throw regError
    if (!registro) return { success: false, error: "Registro no encontrado" }

    // Obtener la factura con todos sus detalles
    const { data: factura, error: factError } = await supabase
      .from("facturas")
      .select(`
        *,
        cliente:clientes (
          id, nombre, apellidos, empresa, nif, email, telefono, direccion
        ),
        reserva:reservas (
          id, codigo, notas
        )
      `)
      .eq("id", registro.factura_id)
      .single()

    if (factError) throw factError

    // Obtener las líneas de la factura
    const { data: lineas, error: lineasError } = await supabase
      .from("lineas_factura")
      .select("*")
      .eq("factura_id", registro.factura_id)
      .order("created_at", { ascending: true })

    const servicios: any[] = lineas || []
    
    // Obtener información de la empresa emisora
    const { data: configFiscal } = await supabase
      .from("configuracion_fiscal")
      .select("*")
      .limit(1)
      .maybeSingle()

    const { data: configEmpresa } = await supabase
      .from("configuracion_empresa")
      .select("*")
      .limit(1)
      .maybeSingle()

    return { 
      success: true, 
      data: {
        registro,
        factura,
        lineas: servicios,
        empresa: configFiscal || configEmpresa
      }
    }
  } catch (error: any) {
    registrarErrorServidor("[Verifactu] Error obteniendo detalle:", error)
    return { success: false, error: error.message }
  }
}

export async function getRegistrosVerifactu(filtros?: { 
  ejercicio?: number
  estado?: string
  desde?: string
  hasta?: string
}) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    let query = supabase
      .from("registro_verifactu")
      .select(`
        *,
        factura:facturas (
          id,
          numero_factura,
          cliente:clientes (nombre, apellidos, empresa)
        )
      `)
      .order("created_at", { ascending: false })

    if (filtros?.ejercicio) {
      query = query.gte("fecha_expedicion", `${filtros.ejercicio}-01-01`)
        .lte("fecha_expedicion", `${filtros.ejercicio}-12-31`)
    }

    if (filtros?.estado) {
      query = query.eq("estado_envio", filtros.estado)
    }

    if (filtros?.desde) {
      query = query.gte("fecha_expedicion", filtros.desde)
    }

    if (filtros?.hasta) {
      query = query.lte("fecha_expedicion", filtros.hasta)
    }

    const { data, error } = await query

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[Verifactu] Error obteniendo registros:", error)
    return { success: false, error: error.message, data: [] }
  }
}

// ============================================
// ENVÍO A AEAT (SIMULACIÓN - EN PRODUCCIÓN USAR API REAL)
// ============================================

export async function enviarFacturaAEAT(registroId: string) {
  const __auth = await exigirModulo("contabilidad", "editar")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Obtener registro
    const { data: registro, error: regError } = await supabase
      .from("registro_verifactu")
      .select("*")
      .eq("id", registroId)
      .single()

    if (regError) throw regError

    // Obtener configuración
    const { data: config } = await supabase
      .from("configuracion_fiscal")
      .select("verifactu_modo")
      .single()

    // En modo test, simular envío exitoso
    if (config?.verifactu_modo === 'test') {
      const csvSimulado = `CSV-${Date.now()}-TEST`
      
      await supabase
        .from("registro_verifactu")
        .update({
          estado_envio: 'aceptado',
          fecha_envio: new Date().toISOString(),
          fecha_respuesta: new Date().toISOString(),
          codigo_respuesta_aeat: '0000',
          mensaje_respuesta_aeat: 'Registro aceptado (modo test)',
          csv_aeat: csvSimulado,
          updated_at: new Date().toISOString()
        })
        .eq("id", registroId)

      revalidatePath("/contabilidad")
      return { 
        success: true, 
        message: "Factura enviada a AEAT (modo test)",
        csv: csvSimulado
      }
    }

    // En modo producción, aquí iría la llamada real a la API de la AEAT
    // Esto requiere certificado digital y conexión con los servicios web de la AEAT
    return { 
      success: false, 
      error: "El envío en modo producción requiere configuración del certificado digital" 
    }

  } catch (error: any) {
    registrarErrorServidor("[Verifactu] Error enviando a AEAT:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// LIBRO DE IVA
// ============================================

export async function getLibroIVAEmitidas(ejercicio: number, periodo?: string) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    let query = supabase
      .from("libro_iva_emitidas")
      .select("*")
      .eq("ejercicio", ejercicio)
      .order("fecha_expedicion", { ascending: false })

    // Soportar múltiples períodos separados por coma
    if (periodo) {
      const periodos = periodo.split(",").map(p => p.trim())
      if (periodos.length === 1) {
        query = query.eq("periodo", periodos[0])
      } else {
        query = query.in("periodo", periodos)
      }
    }

    const { data, error } = await query

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error obteniendo libro IVA emitidas:", error)
    return { success: false, error: error.message, data: [] }
  }
}

export async function getLibroIVARecibidas(ejercicio: number, periodo?: string) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    let query = supabase
      .from("libro_iva_recibidas")
      .select("*")
      .eq("ejercicio", ejercicio)
      .order("fecha_expedicion", { ascending: false })

    // Soportar múltiples períodos separados por coma
    if (periodo) {
      const periodos = periodo.split(",").map(p => p.trim())
      if (periodos.length === 1) {
        query = query.eq("periodo", periodos[0])
      } else {
        query = query.in("periodo", periodos)
      }
    }

    const { data, error } = await query

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error obteniendo libro IVA recibidas:", error)
    return { success: false, error: error.message, data: [] }
  }
}

export async function registrarFacturaRecibida(datos: {
  fecha_expedicion: string
  fecha_recepcion: string
  numero_factura: string
  nif_proveedor: string
  nombre_proveedor: string
  base_imponible: number
  tipo_iva: number
  cuota_iva_soportado: number
  total_factura: number
  documento_url?: string
}) {
  const __auth = await exigirModulo("contabilidad", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    const ejercicio = new Date(datos.fecha_expedicion).getFullYear()
    const mes = new Date(datos.fecha_expedicion).getMonth() + 1
    const periodo = mes.toString().padStart(2, '0')

    const { data, error } = await supabase
      .from("libro_iva_recibidas")
      .insert([{
        ...datos,
        ejercicio,
        periodo,
        cuota_deducible: datos.cuota_iva_soportado, // Por defecto 100% deducible
        fecha_contabilizacion: new Date().toISOString().split('T')[0]
      }])
      .select()
      .single()

    if (error) throw error

    revalidatePath("/contabilidad")
    return { success: true, data }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error registrando factura recibida:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// RESUMEN IVA
// ============================================

export async function getResumenIVA(ejercicio: number, periodo?: string): Promise<{
  success: boolean
  data?: ResumenIVA
  error?: string
}> {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Parsear múltiples períodos
    const periodos = periodo ? periodo.split(",").map(p => p.trim()) : []

    // Obtener IVA repercutido (facturas emitidas)
    let queryEmitidas = supabase
      .from("libro_iva_emitidas")
      .select("total_cuota")
      .eq("ejercicio", ejercicio)

    if (periodos.length === 1) {
      queryEmitidas = queryEmitidas.eq("periodo", periodos[0])
    } else if (periodos.length > 1) {
      queryEmitidas = queryEmitidas.in("periodo", periodos)
    }

    const { data: emitidas, error: emError } = await queryEmitidas

    if (emError) throw emError

    // Obtener IVA soportado (facturas recibidas)
    let queryRecibidas = supabase
      .from("libro_iva_recibidas")
      .select("cuota_deducible")
      .eq("ejercicio", ejercicio)

    if (periodos.length === 1) {
      queryRecibidas = queryRecibidas.eq("periodo", periodos[0])
    } else if (periodos.length > 1) {
      queryRecibidas = queryRecibidas.in("periodo", periodos)
    }

    const { data: recibidas, error: recError } = await queryRecibidas

    if (recError) throw recError

    const ivaRepercutido = emitidas?.reduce((sum, e) => sum + (e.total_cuota || 0), 0) || 0
    const ivaSoportado = recibidas?.reduce((sum, r) => sum + (r.cuota_deducible || 0), 0) || 0

    // Generar etiqueta de período
    let periodoLabel = 'anual'
    if (periodos.length === 1) {
      periodoLabel = periodos[0]
    } else if (periodos.length > 1) {
      periodoLabel = periodos.join(", ")
    }

    return {
      success: true,
      data: {
        ejercicio,
        periodo: periodoLabel,
        iva_repercutido: ivaRepercutido,
        iva_soportado: ivaSoportado,
        resultado: ivaRepercutido - ivaSoportado,
        num_facturas_emitidas: emitidas?.length || 0,
        num_facturas_recibidas: recibidas?.length || 0
      }
    }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error calculando resumen IVA:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// PLAN DE CUENTAS
// ============================================

export async function getCuentasContables(filtros?: { tipo?: string, nivel?: number }) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    let query = supabase
      .from("plan_cuentas")
      .select("*")
      .eq("activa", true)
      .order("codigo", { ascending: true })

    if (filtros?.tipo) {
      query = query.eq("tipo", filtros.tipo)
    }

    if (filtros?.nivel) {
      query = query.eq("nivel", filtros.nivel)
    }

    const { data, error } = await query

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error obteniendo cuentas:", error)
    return { success: false, error: error.message, data: [] }
  }
}

// ============================================
// ASIENTOS CONTABLES
// ============================================

export async function getAsientosContables(filtros?: {
  ejercicio?: number
  periodo?: string
  estado?: string
  desde?: string
  hasta?: string
}) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error, data: [] }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado", data: [] }
  }

  try {
    let query = supabase
      .from("asientos_contables")
      .select(`
        *,
        lineas:lineas_asiento (*)
      `)
      .order("fecha", { ascending: false })
      .order("numero_asiento", { ascending: false })

    if (filtros?.ejercicio) {
      query = query.eq("ejercicio", filtros.ejercicio)
    }

    if (filtros?.periodo) {
      query = query.eq("periodo", filtros.periodo)
    }

    if (filtros?.estado) {
      query = query.eq("estado", filtros.estado)
    }

    if (filtros?.desde) {
      query = query.gte("fecha", filtros.desde)
    }

    if (filtros?.hasta) {
      query = query.lte("fecha", filtros.hasta)
    }

    const { data, error } = await query

    if (error) throw error

    return { success: true, data: data || [] }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error obteniendo asientos:", error)
    return { success: false, error: error.message, data: [] }
  }
}

export async function crearAsientoContable(asiento: {
  fecha: string
  concepto: string
  tipo_documento?: string
  documento_id?: string
  numero_documento?: string
  lineas: Array<{
    codigo_cuenta: string
    debe: number
    haber: number
    concepto?: string
    tercero_nombre?: string
  }>
}) {
  const __auth = await exigirModulo("contabilidad", "crear")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Validar que el asiento cuadra
    const totalDebe = asiento.lineas.reduce((sum, l) => sum + (l.debe || 0), 0)
    const totalHaber = asiento.lineas.reduce((sum, l) => sum + (l.haber || 0), 0)

    if (Math.abs(totalDebe - totalHaber) > 0.01) {
      return { 
        success: false, 
        error: `El asiento no cuadra. Debe: ${totalDebe.toFixed(2)}, Haber: ${totalHaber.toFixed(2)}` 
      }
    }

    const ejercicio = new Date(asiento.fecha).getFullYear()
    const mes = new Date(asiento.fecha).getMonth() + 1
    const periodo = mes.toString().padStart(2, '0')

    // Obtener siguiente número de asiento
    const { data: ultimoAsiento } = await supabase
      .from("asientos_contables")
      .select("numero_asiento")
      .eq("ejercicio", ejercicio)
      .order("numero_asiento", { ascending: false })
      .limit(1)
      .single()

    const numeroAsiento = (ultimoAsiento?.numero_asiento || 0) + 1

    // Crear asiento
    const { data: nuevoAsiento, error: asientoError } = await supabase
      .from("asientos_contables")
      .insert([{
        numero_asiento: numeroAsiento,
        fecha: asiento.fecha,
        ejercicio,
        periodo,
        concepto: asiento.concepto,
        tipo_documento: asiento.tipo_documento,
        documento_id: asiento.documento_id,
        numero_documento: asiento.numero_documento,
        total_debe: totalDebe,
        total_haber: totalHaber,
        estado: 'borrador'
      }])
      .select()
      .single()

    if (asientoError) throw asientoError

    // Crear líneas
    const lineasParaInsertar = asiento.lineas.map((linea, index) => ({
      asiento_id: nuevoAsiento.id,
      codigo_cuenta: linea.codigo_cuenta,
      debe: linea.debe || 0,
      haber: linea.haber || 0,
      concepto: linea.concepto,
      tercero_nombre: linea.tercero_nombre,
      orden: index
    }))

    const { error: lineasError } = await supabase
      .from("lineas_asiento")
      .insert(lineasParaInsertar)

    if (lineasError) throw lineasError

    revalidatePath("/contabilidad")
    return { success: true, data: nuevoAsiento }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error creando asiento:", error)
    return { success: false, error: error.message }
  }
}

// ============================================
// ESTADÍSTICAS Y DASHBOARD
// ============================================

export async function getEstadisticasContabilidad(ejercicio: number) {
  const __auth = await exigirModulo("contabilidad", "ver")
  if (!__auth.ok) return { success: false, error: __auth.error }
  const supabase = createAdminClient()
  if (!supabase) {
    return { success: false, error: "Supabase no configurado" }
  }

  try {
    // Facturas emitidas
    const { count: numFacturasEmitidas } = await supabase
      .from("libro_iva_emitidas")
      .select("*", { count: 'exact', head: true })
      .eq("ejercicio", ejercicio)

    // Facturas recibidas
    const { count: numFacturasRecibidas } = await supabase
      .from("libro_iva_recibidas")
      .select("*", { count: 'exact', head: true })
      .eq("ejercicio", ejercicio)

    // Registros Verifactu pendientes
    const { count: pendientesVerifactu } = await supabase
      .from("registro_verifactu")
      .select("*", { count: 'exact', head: true })
      .eq("estado_envio", "pendiente")

    // Resumen IVA anual
    const resumenIVA = await getResumenIVA(ejercicio)

    // Total facturado
    const { data: totalesEmitidas } = await supabase
      .from("libro_iva_emitidas")
      .select("total_factura")
      .eq("ejercicio", ejercicio)

    const totalFacturado = totalesEmitidas?.reduce((sum, f) => sum + (f.total_factura || 0), 0) || 0

    return {
      success: true,
      data: {
        ejercicio,
        num_facturas_emitidas: numFacturasEmitidas || 0,
        num_facturas_recibidas: numFacturasRecibidas || 0,
        pendientes_verifactu: pendientesVerifactu || 0,
        total_facturado: totalFacturado,
        iva_repercutido: resumenIVA.data?.iva_repercutido || 0,
        iva_soportado: resumenIVA.data?.iva_soportado || 0,
        resultado_iva: resumenIVA.data?.resultado || 0
      }
    }
  } catch (error: any) {
    registrarErrorServidor("[Contabilidad] Error obteniendo estadísticas:", error)
    return { success: false, error: error.message }
  }
}
